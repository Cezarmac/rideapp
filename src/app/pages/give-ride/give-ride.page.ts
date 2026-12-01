import { CommonModule } from '@angular/common';
import { Component, OnInit } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { Router } from '@angular/router';
import {
  IonContent,
  IonIcon,
  IonButton,
  IonButtons,
  IonBackButton,
  ToastController
} from '@ionic/angular/standalone';
import { addIcons } from 'ionicons';
import { closeOutline, searchOutline, addOutline, removeOutline } from 'ionicons/icons';
import { LocationService, LatLng } from '../../core/location.service';
import { RideOfferService, PackageSize } from '../../core/ride-offer.service';
import { GOOGLE_MAPS_API_KEY } from '../../config/maps.config';
import { loadGoogleMaps } from '../../core/google-maps-loader';
import {
  PlaceSuggestionsComponent,
  SelectedPlace
} from '../../components/place-suggestions/place-suggestions.component';

type RideMode = 'person' | 'package';

// Mesmos valores da Ask a Ride (só para a ESTIMATIVA exibida).
// O valor real é calculado no servidor (server/utils/pricing.ts).
const BASE_FARE_USD = 2.5;
const PRICE_PER_MILE_USD = 1.2;

const MAX_SEATS = 6;

@Component({
  selector: 'app-give-ride',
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
  templateUrl: './give-ride.page.html',
  styleUrls: ['../ask-ride/ask-ride.page.scss', './give-ride.page.scss']
})
export class GiveRidePage implements OnInit {
  mode: RideMode = 'person';

  // Saída: começa com a localização atual, mas o motorista pode trocar.
  origin = '';
  originCoords: LatLng | null = null;
  /** Ponto usado para priorizar sugestões perto do motorista. */
  currentCoords: LatLng | null = null;

  destination = '';
  destinationCoords: LatLng | null = null;

  /** Valor do <input type="datetime-local">, ex: 2026-11-16T21:40 */
  departureAt = this.toLocalInputValue(new Date(Date.now() + 30 * 60 * 1000));
  readonly minDepartureAt = this.toLocalInputValue(new Date());

  seats = 1;
  readonly maxSeats = MAX_SEATS;
  packageSize: PackageSize = 'small';

  distanceMiles = 0;
  estimateValue = 0;

  searchingOrigin = false;
  searchingDestination = false;
  saving = false;
  errorMessage = '';

  private geocoder?: google.maps.Geocoder;

  constructor(
    private router: Router,
    private locationService: LocationService,
    private rideOfferService: RideOfferService,
    private toastController: ToastController
  ) {
    addIcons({ closeOutline, searchOutline, addOutline, removeOutline });
  }

  ngOnInit() {
    const address = this.locationService.getAddress();
    const coords = this.locationService.getCoords();
    this.currentCoords = coords;

    if (coords) {
      this.originCoords = coords;
      this.origin = address || `${coords.lat.toFixed(5)}, ${coords.lng.toFixed(5)}`;
    }
  }

  setMode(mode: RideMode) {
    this.mode = mode;
  }

  // ---------- Saída ----------

  clearOrigin() {
    this.origin = '';
    this.originCoords = null;
    this.resetEstimate();
  }

  onOriginChange() {
    if (this.originCoords) {
      this.originCoords = null;
      this.resetEstimate();
    }
  }

  onOriginSelected(place: SelectedPlace) {
    this.errorMessage = '';
    this.origin = place.label;
    this.originCoords = place.coords;
    this.updateEstimate();
  }

  async pickOrigin() {
    this.errorMessage = '';
    if (!this.origin.trim()) {
      this.errorMessage = 'Enter where you are leaving from.';
      return;
    }

    this.searchingOrigin = true;
    try {
      const result = await this.geocodeAddress(this.origin);
      this.origin = result.formatted_address;
      this.originCoords = { lat: result.geometry.location.lat(), lng: result.geometry.location.lng() };
      this.updateEstimate();
    } catch (err) {
      this.errorMessage = err instanceof Error ? err.message : 'Could not find that address.';
    } finally {
      this.searchingOrigin = false;
    }
  }

  // ---------- Destino ----------

  onDestinationChange() {
    if (this.destinationCoords) {
      this.destinationCoords = null;
      this.resetEstimate();
    }
  }

  onDestinationSelected(place: SelectedPlace) {
    this.errorMessage = '';
    this.destination = place.label;
    this.destinationCoords = place.coords;
    this.updateEstimate();
  }

  async pickDestination() {
    this.errorMessage = '';
    if (!this.destination.trim()) {
      this.errorMessage = 'Enter a destination address.';
      return;
    }

    this.searchingDestination = true;
    try {
      const result = await this.geocodeAddress(this.destination);
      this.destination = result.formatted_address;
      this.destinationCoords = { lat: result.geometry.location.lat(), lng: result.geometry.location.lng() };
      this.updateEstimate();
    } catch (err) {
      this.errorMessage = err instanceof Error ? err.message : 'Could not find that address.';
    } finally {
      this.searchingDestination = false;
    }
  }

  // ---------- Lugares ----------

  decreaseSeats() {
    if (this.seats > 1) this.seats--;
  }

  increaseSeats() {
    if (this.seats < MAX_SEATS) this.seats++;
  }

  setPackageSize(size: PackageSize) {
    this.packageSize = size;
  }

  // ---------- Estimativa ----------

  private updateEstimate() {
    if (!this.originCoords || !this.destinationCoords) {
      this.resetEstimate();
      return;
    }
    this.distanceMiles = this.haversineDistanceMiles(this.originCoords, this.destinationCoords);
    this.estimateValue = BASE_FARE_USD + this.distanceMiles * PRICE_PER_MILE_USD;
  }

  private resetEstimate() {
    this.distanceMiles = 0;
    this.estimateValue = 0;
  }

  get canConfirm(): boolean {
    return (
      !!this.originCoords &&
      !!this.destinationCoords &&
      this.distanceMiles > 0 &&
      !!this.departureAt &&
      !this.saving
    );
  }

  async confirm() {
    this.errorMessage = '';

    if (!this.originCoords || !this.destinationCoords || this.distanceMiles <= 0) {
      this.errorMessage = 'Search for the origin and destination before confirming.';
      return;
    }

    const departure = new Date(this.departureAt);
    if (isNaN(departure.getTime()) || departure.getTime() < Date.now() - 60 * 1000) {
      this.errorMessage = 'Choose a date and time in the future.';
      return;
    }

    this.saving = true;
    try {
      await this.rideOfferService.createOffer({
        mode: this.mode,
        origin: this.originCoords,
        destination: this.destinationCoords,
        originAddress: this.origin,
        destinationAddress: this.destination,
        departureAt: departure.toISOString(),
        seats: this.mode === 'person' ? this.seats : null,
        packageSize: this.mode === 'package' ? this.packageSize : null,
        distanceMiles: this.distanceMiles
      });

      const toast = await this.toastController.create({
        message: 'Your ride offer was published!',
        duration: 2500,
        position: 'bottom',
        color: 'success'
      });
      await toast.present();

      this.router.navigateByUrl('/tabs/home', { replaceUrl: true });
    } catch (err) {
      this.errorMessage = err instanceof Error ? err.message : 'Unable to publish your offer.';
    } finally {
      this.saving = false;
    }
  }

  // ---------- Utilitários ----------

  private async geocodeAddress(address: string): Promise<google.maps.GeocoderResult> {
    await loadGoogleMaps(GOOGLE_MAPS_API_KEY);
    if (!this.geocoder) {
      this.geocoder = new google.maps.Geocoder();
    }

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

  private haversineDistanceMiles(a: LatLng, b: LatLng): number {
    const toRad = (deg: number) => (deg * Math.PI) / 180;
    const earthRadiusMiles = 3958.8;

    const dLat = toRad(b.lat - a.lat);
    const dLng = toRad(b.lng - a.lng);
    const lat1 = toRad(a.lat);
    const lat2 = toRad(b.lat);

    const h = Math.sin(dLat / 2) ** 2 + Math.cos(lat1) * Math.cos(lat2) * Math.sin(dLng / 2) ** 2;
    const distance = 2 * earthRadiusMiles * Math.asin(Math.sqrt(h));

    return Math.round(distance * 10) / 10;
  }

  /** Formata a data no padrão do <input type="datetime-local"> (horário local). */
  private toLocalInputValue(date: Date): string {
    const pad = (n: number) => n.toString().padStart(2, '0');
    return (
      `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}` +
      `T${pad(date.getHours())}:${pad(date.getMinutes())}`
    );
  }
}
