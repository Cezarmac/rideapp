import { Injectable } from '@angular/core';
import { LatLng } from './location.service';

export interface RideDetails {
  pickup: LatLng;
  destination: LatLng;
  pickupAddress: string;
  destinationAddress: string;
  mode: string;
  distanceMiles: number;
  estimateValue: number;
  /** ISO 8601. null = corrida para agora. */
  scheduledAt: string | null;
}

/**
 * Carrega os dados da corrida confirmada em "Ask a Ride" até a tela de Payment.
 */
@Injectable({ providedIn: 'root' })
export class RideRequestService {
  private ride: RideDetails | null = null;

  setRide(ride: RideDetails) {
    this.ride = ride;
  }

  getRide(): RideDetails | null {
    return this.ride;
  }

  clear() {
    this.ride = null;
  }
}
