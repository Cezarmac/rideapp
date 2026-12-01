import { Injectable } from '@angular/core';

export interface LatLng {
  lat: number;
  lng: number;
}

/**
 * Guarda a última localização conhecida do usuário (coordenadas + endereço
 * legível), pra ser compartilhada entre páginas — ex: a Home pega a
 * localização via GPS, e a tela "Ask a Ride" usa ela como ponto de partida.
 */
@Injectable({ providedIn: 'root' })
export class LocationService {
  private coords: LatLng | null = null;
  private address: string | null = null;

  setCoords(lat: number, lng: number) {
    this.coords = { lat, lng };
  }

  getCoords(): LatLng | null {
    return this.coords;
  }

  setAddress(address: string) {
    this.address = address;
  }

  getAddress(): string | null {
    return this.address;
  }
}