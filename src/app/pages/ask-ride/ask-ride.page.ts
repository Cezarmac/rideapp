import { CommonModule } from '@angular/common';
import { Component, OnInit } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { Router } from '@angular/router';
import {
  IonContent,
  IonIcon,
  IonButton,
  IonButtons,
  IonBackButton
} from '@ionic/angular/standalone';
import { addIcons } from 'ionicons';
import { closeOutline, searchOutline, locateOutline } from 'ionicons/icons';
import { LocationService, LatLng } from '../../core/location.service';
import { RideRequestService } from '../../core/ride-request.service';
import { GOOGLE_MAPS_API_KEY } from '../../config/maps.config';
import { loadGoogleMaps } from '../../core/google-maps-loader';
import {
  PlaceSuggestionsComponent,
  SelectedPlace
} from '../../components/place-suggestions/place-suggestions.component';

type RideMode = 'person' | 'package';

// Usados só para a ESTIMATIVA exibida. O valor cobrado é recalculado no
// servidor (ride-auth-server/server/utils/pricing.ts) — mantenha iguais.
const BASE_FARE_USD = 2.5;
const PRICE_PER_MILE_USD = 1.2;

/** Igual ao MAX_SCHEDULE_DAYS do servidor (server/utils/rides.ts). */
const MAX_SCHEDULE_DAYS = 6;

/** Até 10 min à frente conta como "agora". */
const NOW_TOLERANCE_MS = 10 * 60 * 1000;

@Component({
  selector: 'app-ask-ride',
  standalone: true,
  imports: [
    CommonModule,
    FormsModule,
    IonContent,
    IonIcon,
    IonButton,
    IonButtons,
    IonBackButton,
    PlaceSuggestionsComponent
  ],
  templateUrl: './ask-ride.page.html',
  styleUrls: ['./ask-ride.page.scss']
})
export class AskRidePage implements OnInit {
  mode: RideMode = 'person';

  // Preenchido a partir da localização atual (LocationService) no ngOnInit.
  // Fica vazio até a Home conseguir o GPS pelo menos uma vez.
  pickupAddress = '';
  pickupCoords: LatLng | null = null;
  /** Localização atual (GPS), usada para priorizar sugestões por perto. */
  gpsCoords: LatLng | null = null;

  /** Data e hora da corrida, no formato do <input type="datetime-local">. */
  dateTime = this.toLocalInputValue(new Date());
  /** Não deixa escolher um horário no passado. */
  minDateTime = this.toLocalInputValue(new Date());
  /** Até 6 dias à frente (a pré-autorização do cartão dura ~7 dias). */
  maxDateTime = this.toLocalInputValue(new Date(Date.now() + MAX_SCHEDULE_DAYS * 24 * 60 * 60 * 1000));
  destination = '';
  distanceMiles = 0;
  estimateValue = 0;

  searchingPickup = false;
  searchingDestination = false;
  destinationError = '';

  destinationCoords: LatLng | null = null;
  private geocoder?: google.maps.Geocoder;

  constructor(
    private router: Router,
    private locationService: LocationService,
    private rideRequestService: RideRequestService
  ) {
    addIcons({ closeOutline, searchOutline, locateOutline });
  }

  ngOnInit() {
    this.useMyLocation();
    this.refreshMinDateTime();
  }

  /** Atualiza o mínimo para "agora" e corrige o valor se ele ficou no passado. */
  refreshMinDateTime() {
    this.minDateTime = this.toLocalInputValue(new Date());
    this.maxDateTime = this.toLocalInputValue(new Date(Date.now() + MAX_SCHEDULE_DAYS * 24 * 60 * 60 * 1000));
    if (!this.dateTime || this.dateTime < this.minDateTime) {
      this.dateTime = this.minDateTime;
    } else if (this.dateTime > this.maxDateTime) {
      this.dateTime = this.maxDateTime;
    }
  }

  /** true quando a corrida é para mais tarde (não "agora"). */
  get isScheduled(): boolean {
    return this.scheduledDate.getTime() > Date.now() + NOW_TOLERANCE_MS;
  }

  /** Chamado quando o usuário muda a data/hora: nunca aceita o passado. */
  onDateTimeChange() {
    this.destinationError = '';
    this.refreshMinDateTime();
  }

  /** A data/hora escolhida como Date (horário local do aparelho). */
  get scheduledDate(): Date {
    return new Date(this.dateTime);
  }

  setMode(mode: RideMode) {
    this.mode = mode;
  }

  // ---------- Ponto de partida ----------

  /** Volta a partida para a localização atual (GPS da tela inicial). */
  useMyLocation() {
    const address = this.locationService.getAddress();
    const coords = this.locationService.getCoords();
    this.gpsCoords = coords;
    this.pickupCoords = coords;

    if (address) {
      this.pickupAddress = address;
    } else if (coords) {
      // Ainda não tem endereço legível, mas já temos coordenadas.
      this.pickupAddress = `${coords.lat.toFixed(5)}, ${coords.lng.toFixed(5)}`;
    } else {
      // A Home ainda não conseguiu localização (GPS negado/indisponível).
      this.pickupAddress = '';
    }
    this.recalculate();
  }

  clearPickup() {
    this.pickupAddress = '';
    this.pickupCoords = null;
    this.resetEstimate();
  }

  /** Editou o texto da partida: invalida a posição antiga e reabre as sugestões. */
  onPickupChange() {
    this.destinationError = '';
    if (this.pickupCoords) {
      this.pickupCoords = null;
      this.resetEstimate();
    }
  }

  onPickupSelected(place: SelectedPlace) {
    this.destinationError = '';
    this.pickupAddress = place.label;
    this.pickupCoords = place.coords;
    this.recalculate();
  }

  /** Busca da partida pela lupa ou Enter. */
  async pickPickup() {
    this.destinationError = '';
    if (!this.pickupAddress.trim()) {
      this.destinationError = 'Enter a pickup address.';
      return;
    }

    this.searchingPickup = true;
    try {
      const found = await this.searchPlace(this.pickupAddress, this.locationService.getCoords());
      this.pickupAddress = found.label;
      this.pickupCoords = found.coords;
      this.recalculate();
    } catch (err) {
      this.destinationError = err instanceof Error ? err.message : 'Could not find that address.';
    } finally {
      this.searchingPickup = false;
    }
  }

  /**
   * Se o usuário editar o texto do destino depois de já ter escolhido um,
   * invalida a distância/estimativa antigas e reabre as sugestões.
   */
  onDestinationChange() {
    this.destinationError = '';
    if (this.distanceMiles > 0 || this.estimateValue > 0 || this.destinationCoords) {
      this.distanceMiles = 0;
      this.estimateValue = 0;
      this.destinationCoords = null;
    }
  }

  /** Chamado quando o passageiro toca numa sugestão da lista. */
  onDestinationSelected(place: SelectedPlace) {
    this.destinationError = '';
    this.applyDestination(place.label, place.coords);
  }

  /**
   * Busca pelo botão de lupa ou Enter (para quem digita o endereço completo).
   * Tenta primeiro como lugar (Places) e depois como endereço (Geocoder).
   */
  async pickDestination() {
    this.destinationError = '';

    if (!this.destination.trim()) {
      this.destinationError = 'Enter a destination address.';
      return;
    }

    this.searchingDestination = true;
    try {
      const found = await this.searchPlace(this.destination, this.pickupCoords ?? this.locationService.getCoords());
      this.applyDestination(found.label, found.coords);
    } catch (err) {
      this.destinationError = err instanceof Error ? err.message : 'Could not find that address.';
      this.resetEstimate();
      this.destinationCoords = null;
    } finally {
      this.searchingDestination = false;
    }
  }

  /** Procura como lugar (Places) e, se não achar, como endereço (Geocoder). */
  private async searchPlace(text: string, near: LatLng | null): Promise<{ label: string; coords: LatLng }> {
    await loadGoogleMaps(GOOGLE_MAPS_API_KEY);

    const found = near ? await this.findPlace(text, near) : null;
    if (found) return found;

    if (!this.geocoder) {
      this.geocoder = new google.maps.Geocoder();
    }
    const result = await this.geocodeAddress(text);
    return {
      label: result.formatted_address,
      coords: { lat: result.geometry.location.lat(), lng: result.geometry.location.lng() }
    };
  }

  private applyDestination(label: string, coords: LatLng) {
    this.destination = label;
    this.destinationCoords = coords;
    this.recalculate();
  }

  /** Recalcula distância e valor quando partida e destino estão definidos. */
  private recalculate() {
    if (!this.pickupCoords || !this.destinationCoords) {
      this.resetEstimate();
      return;
    }
    this.distanceMiles = this.haversineDistanceMiles(this.pickupCoords, this.destinationCoords);
    this.estimateValue = BASE_FARE_USD + this.distanceMiles * PRICE_PER_MILE_USD;
  }

  private resetEstimate() {
    this.distanceMiles = 0;
    this.estimateValue = 0;
  }

  /** Busca por nome de lugar usando o Places API (New). */
  private async findPlace(
    query: string,
    near: LatLng
  ): Promise<{ label: string; coords: LatLng } | null> {
    try {
      const { Place } = (await google.maps.importLibrary('places')) as google.maps.PlacesLibrary;

      const { places } = await Place.searchByText({
        textQuery: query,
        fields: ['displayName', 'formattedAddress', 'location'],
        locationBias: { center: near, radius: 50000 },
        maxResultCount: 1
      });

      const place = places?.[0];
      if (!place?.location) {
        return null;
      }

      const name = place.displayName ?? '';
      const address = place.formattedAddress ?? '';
      return {
        label: name && !address.startsWith(name) ? `${name}, ${address}` : address,
        coords: { lat: place.location.lat(), lng: place.location.lng() }
      };
    } catch (err) {
      console.warn('Places search failed, falling back to geocoder:', err);
      return null;
    }
  }

  private geocodeAddress(address: string): Promise<google.maps.GeocoderResult> {
    return new Promise((resolve, reject) => {
      this.geocoder!.geocode({ address }, (results, status) => {
        if (status === google.maps.GeocoderStatus.OK && results && results[0]) {
          resolve(results[0]);
        } else {
          reject(new Error(`Address not found (status: ${status}).`));
        }
      });
    });
  }

  private haversineDistanceMiles(
    a: { lat: number; lng: number },
    b: { lat: number; lng: number }
  ): number {
    const toRad = (deg: number) => (deg * Math.PI) / 180;
    const earthRadiusMiles = 3958.8;

    const dLat = toRad(b.lat - a.lat);
    const dLng = toRad(b.lng - a.lng);
    const lat1 = toRad(a.lat);
    const lat2 = toRad(b.lat);

    const h =
      Math.sin(dLat / 2) ** 2 + Math.cos(lat1) * Math.cos(lat2) * Math.sin(dLng / 2) ** 2;
    const distance = 2 * earthRadiusMiles * Math.asin(Math.sqrt(h));

    return Math.round(distance * 10) / 10;
  }

  /**
   * Só libera o Confirm depois de um destino ser resolvido com sucesso.
   */
  get canConfirm(): boolean {
    return (
      this.pickupCoords !== null &&
      this.destinationCoords !== null &&
      this.destination.trim().length > 0 &&
      this.distanceMiles > 0
    );
  }

  confirm() {
    // O horário pode ter "envelhecido" enquanto a tela estava aberta.
    this.refreshMinDateTime();
    if (isNaN(this.scheduledDate.getTime())) {
      this.destinationError = 'Choose a valid date and time.';
      return;
    }

    if (!this.canConfirm) {
      this.destinationError = 'Choose the pickup and destination before confirming.';
      return;
    }

    if (!this.pickupCoords || !this.destinationCoords) {
      this.destinationError = 'Choose the pickup and destination before confirming.';
      return;
    }

    this.rideRequestService.setRide({
      pickup: this.pickupCoords,
      destination: this.destinationCoords,
      pickupAddress: this.pickupAddress,
      destinationAddress: this.destination,
      mode: this.mode,
      distanceMiles: this.distanceMiles,
      estimateValue: this.estimateValue,
      scheduledAt: this.isScheduled ? this.scheduledDate.toISOString() : null
    });
    this.router.navigateByUrl('/payment');
  }

  /** Formata para o <input type="datetime-local"> (ex.: 2026-12-25T10:30), no horário local. */
  private toLocalInputValue(date: Date): string {
    const pad = (n: number) => n.toString().padStart(2, '0');
    return (
      `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}` +
      `T${pad(date.getHours())}:${pad(date.getMinutes())}`
    );
  }

}
