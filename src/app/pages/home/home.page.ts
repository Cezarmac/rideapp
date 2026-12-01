import { Component, ElementRef, ViewChild, AfterViewInit, OnDestroy } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { Router } from '@angular/router';
import { Geolocation } from '@capacitor/geolocation';
import {
  IonHeader,
  IonToolbar,
  IonTitle,
  IonContent,
  IonButton,
  IonIcon,
  AlertController
} from '@ionic/angular/standalone';
import { addIcons } from 'ionicons';
import { searchOutline, closeOutline, locateOutline, lockClosedOutline } from 'ionicons/icons';
import { GOOGLE_MAPS_API_KEY } from '../../config/maps.config';
import { loadGoogleMaps } from '../../core/google-maps-loader';
import { LocationService } from '../../core/location.service';
import { UserService } from '../../core/user.service';

type DriverStatus = 'pending' | 'approved' | 'rejected' | null;

@Component({
  selector: 'app-home',
  standalone: true,
  imports: [
    CommonModule,
    FormsModule,
    IonHeader,
    IonToolbar,
    IonTitle,
    IonContent,
    IonButton,
    IonIcon
  ],
  templateUrl: './home.page.html',
  styleUrls: ['./home.page.scss']
})
export class HomePage implements AfterViewInit, OnDestroy {
  @ViewChild('mapContainer') mapContainerRef?: ElementRef<HTMLDivElement>;

  searchLocation = '';
  locating = true;
  locationError = '';
  mapLoadError = '';

  // Fallback center used until we know the user's real position (or if they deny permission).
  private readonly fallbackCenter: google.maps.LatLngLiteral = { lat: -15.6467, lng: -56.1325 }; // Várzea Grande, MT

  private map?: google.maps.Map;
  private userMarker?: google.maps.Marker;
  private geocoder?: google.maps.Geocoder;

  /** A faixa roxa "Driver" no topo só aparece para motoristas aprovados. */
  isDriver = false;
  driverStatus: DriverStatus = null;

   /** Texto do card "Give a Ride" quando bloqueado. */
  get lockedMessage(): string {
    switch (this.driverStatus) {
      case 'pending':
        return 'Driver registration under review';
      case 'rejected':
        return 'Driver registration not approved';
      default:
        return 'Available for drivers only';
    }
  }

  constructor(
    private router: Router,
    private locationService: LocationService,
    private userService: UserService,
    private alertController: AlertController
  ) {
    addIcons({ searchOutline, closeOutline, locateOutline, lockClosedOutline });
  }

  /**
   * O Ionic mantém as páginas das tabs em cache: ngOnInit roda uma vez só.
   * ionViewWillEnter roda toda vez que a tela aparece, então o status de
   * motorista é conferido de novo (depois do login, de uma aprovação, etc).
   */
  async ionViewWillEnter() {
    await this.refreshDriverStatus();
  }

  private async refreshDriverStatus() {
    try {
      const user = await this.userService.me();
      this.isDriver = user.isDriver === true;
      this.driverStatus = (user as { driverStatus?: DriverStatus }).driverStatus ?? null;
    } catch (err) {
      console.error('Failed to load user for driver check:', err);
      this.isDriver = false;
      this.driverStatus = null;
    }
  }

  async ngAfterViewInit() {
    try {
      await loadGoogleMaps(GOOGLE_MAPS_API_KEY);
      this.initMap();
      this.geocoder = new google.maps.Geocoder();
      this.locateUser();
    } catch (err) {
      const message = err instanceof Error ? err.message : String(err);
      this.mapLoadError = `Unable to load Google Maps: ${message}`;
      console.error('Google Maps load error:', err);
      this.locating = false;
    }
  }

  ngOnDestroy() {
    // google.maps.Map instances don't need explicit teardown.
  }

  private initMap() {
    if (!this.mapContainerRef) {
      return;
    }

    this.map = new google.maps.Map(this.mapContainerRef.nativeElement, {
      center: this.fallbackCenter,
      zoom: 13,
      disableDefaultUI: true,
      zoomControl: false
    });
  }

  async locateUser() {
    this.locating = true;
    this.locationError = '';

    try {
      const position = await Geolocation.getCurrentPosition({
        enableHighAccuracy: true,
        timeout: 10000
      });
      const { latitude, longitude } = position.coords;
      this.setUserLocation(latitude, longitude);
    } catch (err) {
      this.locationError = 'Unable to get your location. Check your browser/device GPS permission.';
    } finally {
      this.locating = false;
    }
  }

  private setUserLocation(lat: number, lng: number) {
    if (!this.map) {
      return;
    }

    const position: google.maps.LatLngLiteral = { lat, lng };
    this.map.setCenter(position);
    this.map.setZoom(16);

    if (this.userMarker) {
      this.userMarker.setPosition(position);
    } else {
      this.userMarker = new google.maps.Marker({
        position,
        map: this.map,
        title: 'You are here'
      });
    }

    // Guarda a localização pra outras telas (ex: Ask a Ride) reaproveitarem,
    // e converte as coordenadas num endereço legível.
    this.locationService.setCoords(lat, lng);
    this.reverseGeocode(position);
  }

  private reverseGeocode(position: google.maps.LatLngLiteral) {
    if (!this.geocoder) {
      return;
    }

    this.geocoder.geocode({ location: position }, (results, status) => {
      if (status === google.maps.GeocoderStatus.OK && results && results[0]) {
        this.locationService.setAddress(results[0].formatted_address);
      } else {
        console.error(
          `Reverse geocoding failed (status: ${status}). ` +
            'Check that "Geocoding API" is enabled in the Google Cloud Console ' +
            'for the same key used in maps.config.ts.'
        );
      }
    });
  }

  clearSearch() {
    this.searchLocation = '';
  }

  askForRide() {
    this.router.navigateByUrl('/ask-ride');
  }

  async giveARide() {
    // Confere de novo na hora do clique: o status pode ter mudado.
    await this.refreshDriverStatus();

    if (this.isDriver) {
      //this.router.navigateByUrl('/tabs/ride');
      this.router.navigateByUrl('/give-ride');
      return;
    }

    const messages: Record<string, string> = {
      pending: 'Your driver registration is under review. You will be able to give rides once it is approved.',
      rejected: 'Your driver registration was not approved. Please contact support.'
    };

    const alert = await this.alertController.create({
      header: 'Driver only',
      message: (this.driverStatus && messages[this.driverStatus]) ||
        'You need to register as a driver to give rides.',
      buttons: ['OK']
    });
    await alert.present();
  }
}