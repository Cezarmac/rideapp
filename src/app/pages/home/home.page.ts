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
import {
  PlaceSuggestionsComponent,
  SelectedPlace
} from '../../components/place-suggestions/place-suggestions.component';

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
    IonIcon,
    PlaceSuggestionsComponent
  ],
  templateUrl: './home.page.html',
  styleUrls: ['./home.page.scss']
})
export class HomePage implements AfterViewInit, OnDestroy {
  @ViewChild('mapContainer') mapContainerRef?: ElementRef<HTMLDivElement>;

  searchLocation = '';
  /** true depois que a busca foi resolvida (esconde as sugestões). */
  searchResolved = false;
  searching = false;
  searchError = '';
  /** Posição do GPS, usada para priorizar sugestões perto do usuário. */
  gpsCoords: { lat: number; lng: number } | null = null;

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
      this.gpsCoords = { lat: latitude, lng: longitude };
      this.searchLocation = '';
      this.searchResolved = false;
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
    this.searchResolved = false;
    this.searchError = '';
  }

  onSearchChange() {
    this.searchResolved = false;
    this.searchError = '';
  }

  /** Tocou numa sugestão: esse lugar vira o ponto de partida. */
  onSearchSelected(place: SelectedPlace) {
    this.setPickup(place.label, place.coords.lat, place.coords.lng);
  }

  /** Lupa ou Enter: procura como lugar e, se não achar, como endereço. */
  async search() {
    const text = this.searchLocation.trim();
    this.searchError = '';
    if (!text) {
      return;
    }

    this.searching = true;
    try {
      await loadGoogleMaps(GOOGLE_MAPS_API_KEY);
      const found = (await this.findPlace(text)) ?? (await this.geocodeText(text));
      this.setPickup(found.label, found.lat, found.lng);
    } catch (err) {
      this.searchError = err instanceof Error ? err.message : 'Could not find that place.';
    } finally {
      this.searching = false;
    }
  }

  /**
   * Define o ponto de partida: centraliza o mapa, move o marcador e guarda
   * no LocationService (a tela Ask a Ride usa esse valor).
   */
  private setPickup(label: string, lat: number, lng: number) {
    this.searchLocation = label;
    this.searchResolved = true;

    if (this.map) {
      const position = { lat, lng };
      this.map.setCenter(position);
      this.map.setZoom(16);
      if (this.userMarker) {
        this.userMarker.setPosition(position);
      } else {
        this.userMarker = new google.maps.Marker({ position, map: this.map, title: 'Pickup' });
      }
    }

    this.locationService.setCoords(lat, lng);
    this.locationService.setAddress(label);
  }

  private async findPlace(text: string): Promise<{ label: string; lat: number; lng: number } | null> {
    try {
      const { Place } = (await google.maps.importLibrary('places')) as google.maps.PlacesLibrary;
      const request: google.maps.places.SearchByTextRequest = {
        textQuery: text,
        fields: ['displayName', 'formattedAddress', 'location'],
        maxResultCount: 1
      };
      if (this.gpsCoords) {
        request.locationBias = { center: this.gpsCoords, radius: 50000 };
      }
      const { places } = await Place.searchByText(request);
      const place = places?.[0];
      if (!place?.location) return null;

      const name = place.displayName ?? '';
      const address = place.formattedAddress ?? '';
      return {
        label: name && !address.startsWith(name) ? `${name}, ${address}` : address,
        lat: place.location.lat(),
        lng: place.location.lng()
      };
    } catch (err) {
      console.warn('Places search failed, falling back to geocoder:', err);
      return null;
    }
  }

  private geocodeText(text: string): Promise<{ label: string; lat: number; lng: number }> {
    if (!this.geocoder) {
      this.geocoder = new google.maps.Geocoder();
    }
    return new Promise((resolve, reject) => {
      this.geocoder!.geocode({ address: text }, (results, status) => {
        if (status === google.maps.GeocoderStatus.OK && results && results[0]) {
          const r = results[0];
          resolve({ label: r.formatted_address, lat: r.geometry.location.lat(), lng: r.geometry.location.lng() });
        } else {
          reject(new Error(`Place not found (status: ${status}).`));
        }
      });
    });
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