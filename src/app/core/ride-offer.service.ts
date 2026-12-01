import { Injectable } from '@angular/core';
import { API_BASE_URL } from '../config/api.config';
import { getAuthToken } from './auth-storage';
import { LatLng } from './location.service';

export type PackageSize = 'small' | 'medium' | 'large';

export interface CreateRideOffer {
  mode: 'person' | 'package';
  origin: LatLng;
  destination: LatLng;
  originAddress: string;
  destinationAddress: string;
  /** ISO 8601 (UTC) */
  departureAt: string;
  seats: number | null;
  packageSize: PackageSize | null;
  distanceMiles: number;
}

export interface RideOffer extends CreateRideOffer {
  id: number;
  driverUserId: number;
  priceUsd: number;
  status: 'open' | 'full' | 'cancelled' | 'completed';
  createdAt: string;
}

@Injectable({ providedIn: 'root' })
export class RideOfferService {
  async createOffer(offer: CreateRideOffer): Promise<RideOffer> {
    const token = getAuthToken();
    if (!token) {
      throw new Error('You need to sign in again.');
    }

    let response: Response;
    try {
      response = await fetch(`${API_BASE_URL}/ride-offers`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`
        },
        body: JSON.stringify(offer)
      });
    } catch {
      throw new Error('Unable to connect to the API.');
    }

    if (!response.ok) {
      let message = `Error ${response.status}`;
      try {
        const body = (await response.json()) as { statusMessage?: string; message?: string };
        message = body.statusMessage || body.message || message;
      } catch {
        // sem corpo JSON
      }
      throw new Error(message);
    }

    return (await response.json()) as RideOffer;
  }
}