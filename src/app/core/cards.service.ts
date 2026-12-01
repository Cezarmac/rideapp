import { Injectable } from '@angular/core';
import { authRequest } from './api-request';

export interface Card {
  id: string; // id do PaymentMethod no Stripe (pm_...)
  brand: string;
  last4: string;
  expMonth: number;
  expYear: number;
  holderName: string | null;
  createdAt: string;
}

@Injectable({ providedIn: 'root' })
export class CardsService {
  async list(): Promise<Card[]> {
    const res = await authRequest<{ cards: Card[] }>('/cards', 'GET');
    return res.cards;
  }

  async remove(id: string): Promise<void> {
    await authRequest<{ success: boolean }>(`/cards/${encodeURIComponent(id)}`, 'DELETE');
  }

  /**
   * Pede ao servidor um SetupIntent. O client_secret devolvido é usado com o
   * Stripe Elements para salvar o cartão direto no Stripe.
   */
  async createSetupIntent(): Promise<string> {
    const res = await authRequest<{ clientSecret: string }>('/payments/setup-intent', 'POST');
    return res.clientSecret;
  }
}