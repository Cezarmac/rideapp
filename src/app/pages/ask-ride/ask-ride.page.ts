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
import { closeOutline, searchOutline } from 'ionicons/icons';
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

  dateTime = this.formatDateTime(new Date());
  destination = '';
  distanceMiles = 0;
  estimateValue = 0;

  searchingDestination = false;
  destinationError = '';

  destinationCoords: LatLng | null = null;
  private geocoder?: google.maps.Geocoder;

  constructor(
    private router: Router,
    private locationService: LocationService,
    private rideRequestService: RideRequestService
  ) {
    addIcons({ closeOutline, searchOutline });
  }

  ngOnInit() {
    const address = this.locationService.getAddress();
    const coords = this.locationService.getCoords();
    this.pickupCoords = coords;

    if (address) {
      this.pickupAddress = address;
    } else if (coords) {
      // Ainda não tem endereço legível (geocodificação pode não ter terminado),
      // mas já temos coordenadas — mostra elas como fallback.
      this.pickupAddress = `${coords.lat.toFixed(5)}, ${coords.lng.toFixed(5)}`;
    } else {
      // A Home ainda não conseguiu localização nenhuma (GPS negado/indisponível).
      this.pickupAddress = '';
    }
  }

  setMode(mode: RideMode) {
    this.mode = mode;
  }

  clearPickup() {
    this.pickupAddress = '';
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

    const pickupCoords = this.locationService.getCoords();
    if (!pickupCoords) {
      this.destinationError = "We don't have your pickup location yet. Go back to Home and try again.";
      return;
    }

    this.searchingDestination = true;
    try {
      await loadGoogleMaps(GOOGLE_MAPS_API_KEY);

      let found = await this.findPlace(this.destination, pickupCoords);

      if (!found) {
        if (!this.geocoder) {
          this.geocoder = new google.maps.Geocoder();
        }
        const result = await this.geocodeAddress(this.destination);
        found = {
          label: result.formatted_address,
          coords: { lat: result.geometry.location.lat(), lng: result.geometry.location.lng() }
        };
      }

      this.applyDestination(found.label, found.coords);
    } catch (err) {
      this.destinationError = err instanceof Error ? err.message : 'Could not find that address.';
      this.distanceMiles = 0;
      this.estimateValue = 0;
      this.destinationCoords = null;
    } finally {
      this.searchingDestination = false;
    }
  }

  private applyDestination(label: string, coords: LatLng) {
    const pickupCoords = this.locationService.getCoords();
    if (!pickupCoords) {
      this.destinationError = "We don't have your pickup location yet. Go back to Home and try again.";
      return;
    }

    this.destination = label;
    this.destinationCoords = coords;
    this.distanceMiles = this.haversineDistanceMiles(pickupCoords, coords);
    this.estimateValue = BASE_FARE_USD + this.distanceMiles * PRICE_PER_MILE_USD;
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
    return this.destination.trim().length > 0 && this.distanceMiles > 0 && this.destinationCoords !== null;
  }

  confirm() {
    if (!this.canConfirm) {
      this.destinationError = 'Search for a destination before confirming.';
      return;
    }

    const pickupCoords = this.locationService.getCoords();
    if (!pickupCoords || !this.destinationCoords) {
      this.destinationError = "We don't have your pickup location yet. Go back to Home and try again.";
      return;
    }

    this.rideRequestService.setRide({
      pickup: pickupCoords,
      destination: this.destinationCoords,
      pickupAddress: this.pickupAddress,
      destinationAddress: this.destination,
      mode: this.mode,
      distanceMiles: this.distanceMiles,
      estimateValue: this.estimateValue
    });
    this.router.navigateByUrl('/payment');
  }

  private formatDateTime(date: Date): string {
    const pad = (n: number) => n.toString().padStart(2, '0');

    const month = pad(date.getMonth() + 1);
    const day = pad(date.getDate());
    const year = date.getFullYear();

    let hours = date.getHours();
    const minutes = pad(date.getMinutes());
    const ampm = hours >= 12 ? 'PM' : 'AM';
    hours = hours % 12 || 12;

    return `${month}/${day}/${year} ${pad(hours)}:${minutes} ${ampm}`;
  }
}
