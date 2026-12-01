import { Injectable } from '@angular/core';
import { authRequest } from './api-request';
import { LatLng } from './location.service';

export type RideStatus = 'pending_payment' | 'requested' | 'accepted' | 'canceled' | 'payment_failed';

export interface Ride {
  id: number;
  status: RideStatus;
  mode: string;
  role: 'passenger' | 'driver';
  pickupAddress: string | null;
  destinationAddress: string | null;
  distanceMiles: number;
  amount: number; // em dólares
  distanceFromHomeKm: number | null;
  createdAt: string;
  acceptedAt: string | null;
}

export interface CreateRideInput {
  paymentMethodId: string;
  pickup: LatLng;
  destination: LatLng;
  pickupAddress: string;
  destinationAddress: string;
  mode: string;
}

export interface CreateRideResult {
  ride: Ride;
  paymentStatus: string;
  clientSecret: string | null;
}

@Injectable({ providedIn: 'root' })
export class RidesService {
  /** Solicita a corrida e pré-autoriza o pagamento. */
  create(input: CreateRideInput): Promise<CreateRideResult> {
    return authRequest<CreateRideResult>('/rides', 'POST', input);
  }

  /** Após o 3D Secure, confirma a pré-autorização e libera a corrida para os motoristas. */
  async confirmPayment(rideId: number): Promise<Ride> {
    const res = await authRequest<{ ride: Ride }>(`/rides/${rideId}/confirm-payment`, 'POST');
    return res.ride;
  }

  /** Corridas do usuário (como passageiro ou motorista). */
  async mine(): Promise<Ride[]> {
    const res = await authRequest<{ rides: Ride[] }>('/rides/mine', 'GET');
    return res.rides;
  }

  /** Corridas aguardando motorista perto da casa do motorista (até 100 km). */
  // async available(): Promise<Ride[]> {
  //   const res = await authRequest<{ rides: Ride[] }>('/rides/available', 'GET');
  //   return res.rides;
  // }

  async available(): Promise<Ride[]> {
  console.log('Chamando endpoint /rides/available');

  try {
    const res = await authRequest<{ rides: Ride[] }>(
      '/rides/available',
      'GET'
    );

    console.log('RESPOSTA /rides/available:', res);

    return res.rides;

  } catch (error: any) {

    console.error('ERRO /rides/available:', error);
    console.error('MESSAGE:', error?.message);
    console.error('STATUS:', error?.status);
    console.error('ERROR:', error?.error);

    throw error;
  }
}

  async accept(rideId: number): Promise<void> {
    await authRequest(`/rides/${rideId}/accept`, 'POST');
  }

  async cancel(rideId: number): Promise<void> {
    await authRequest(`/rides/${rideId}/cancel`, 'POST');
  }
}