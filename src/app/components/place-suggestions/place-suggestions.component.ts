import { CommonModule } from '@angular/common';
import { Component, EventEmitter, Input, OnChanges, OnDestroy, Output, SimpleChanges } from '@angular/core';
import { IonIcon } from '@ionic/angular/standalone';
import { addIcons } from 'ionicons';
import { locationOutline } from 'ionicons/icons';
import { GOOGLE_MAPS_API_KEY } from '../../config/maps.config';
import { loadGoogleMaps } from '../../core/google-maps-loader';
import { LatLng } from '../../core/location.service';

export interface SelectedPlace {
  label: string;
  coords: LatLng;
}

interface Suggestion {
  mainText: string;
  secondaryText: string;
  prediction: google.maps.places.PlacePrediction;
}

const DEBOUNCE_MS = 300;
const MIN_CHARS = 3;
const BIAS_RADIUS_M = 50000; // 50 km

/**
 * Lista de sugestões de lugares (Google Places Autocomplete - API New).
 *
 * Uso: coloque logo abaixo do campo de texto, dentro de um elemento com
 * position: relative.
 *
 *   <app-place-suggestions
 *     [query]="destination"
 *     [resolved]="hasDestinationCoords"
 *     [bias]="pickupCoords"
 *     (selected)="onDestinationSelected($event)">
 *   </app-place-suggestions>
 *
 * - query: o texto digitado
 * - resolved: true quando o campo já tem um lugar escolhido (esconde a lista)
 * - bias: prioriza resultados perto desse ponto
 */
@Component({
  selector: 'app-place-suggestions',
  standalone: true,
  imports: [CommonModule, IonIcon],
  templateUrl: './place-suggestions.component.html',
  styleUrls: ['./place-suggestions.component.scss']
})
export class PlaceSuggestionsComponent implements OnChanges, OnDestroy {
  @Input() query = '';
  @Input() resolved = false;
  @Input() bias: LatLng | null = null;

  @Output() selected = new EventEmitter<SelectedPlace>();

  suggestions: Suggestion[] = [];
  loading = false;
  selecting = false;
  error = '';

  private timer?: ReturnType<typeof setTimeout>;
  private requestId = 0;
  private sessionToken?: google.maps.places.AutocompleteSessionToken;

  constructor() {
    addIcons({ locationOutline });
  }

  get open(): boolean {
    return !this.resolved && (this.suggestions.length > 0 || !!this.error);
  }

  ngOnChanges(changes: SimpleChanges) {
    if (!changes['query'] && !changes['resolved']) {
      return;
    }

    clearTimeout(this.timer);

    const text = (this.query ?? '').trim();
    if (this.resolved || text.length < MIN_CHARS) {
      this.clear();
      return;
    }

    this.timer = setTimeout(() => this.fetchSuggestions(text), DEBOUNCE_MS);
  }

  ngOnDestroy() {
    clearTimeout(this.timer);
  }

  private clear() {
    this.requestId++; // descarta respostas que ainda estão chegando
    this.suggestions = [];
    this.loading = false;
    this.error = '';
  }

  private async fetchSuggestions(input: string) {
    const id = ++this.requestId;
    this.loading = true;
    this.error = '';

    try {
      await loadGoogleMaps(GOOGLE_MAPS_API_KEY);
      const { AutocompleteSuggestion, AutocompleteSessionToken } =
        (await google.maps.importLibrary('places')) as google.maps.PlacesLibrary;

      // Uma "sessão" = digitação + escolha. O Google cobra por sessão.
      if (!this.sessionToken) {
        this.sessionToken = new AutocompleteSessionToken();
      }

      const request: google.maps.places.AutocompleteRequest = {
        input,
        sessionToken: this.sessionToken
      };
      if (this.bias) {
        request.locationBias = { center: this.bias, radius: BIAS_RADIUS_M };
      }

      const { suggestions } = await AutocompleteSuggestion.fetchAutocompleteSuggestions(request);

      if (id !== this.requestId) return; // chegou uma resposta mais nova

      this.suggestions = suggestions
        .filter((s) => !!s.placePrediction)
        .slice(0, 5)
        .map((s) => {
          const p = s.placePrediction!;
          return {
            mainText: p.mainText?.text ?? p.text.text,
            secondaryText: p.secondaryText?.text ?? '',
            prediction: p
          };
        });
    } catch (err) {
      if (id !== this.requestId) return;
      console.warn('Place suggestions failed:', err);
      this.suggestions = [];
      this.error = 'Suggestions unavailable. Use the search button.';
    } finally {
      if (id === this.requestId) this.loading = false;
    }
  }

  async choose(s: Suggestion) {
    this.selecting = true;
    try {
      const place = s.prediction.toPlace();
      await place.fetchFields({ fields: ['displayName', 'formattedAddress', 'location'] });

      if (!place.location) {
        throw new Error('This place has no location.');
      }

      const name = place.displayName ?? s.mainText;
      const address = place.formattedAddress ?? s.secondaryText;
      const label = name && !address.startsWith(name) ? `${name}, ${address}` : address;

      // Fecha a sessão de cobrança; a próxima digitação abre outra.
      this.sessionToken = undefined;
      this.clear();

      this.selected.emit({
        label,
        coords: { lat: place.location.lat(), lng: place.location.lng() }
      });
    } catch (err) {
      console.warn('Failed to load place details:', err);
      this.error = 'Could not load this place. Try another one.';
    } finally {
      this.selecting = false;
    }
  }
}
