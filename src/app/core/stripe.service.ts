import { Injectable } from '@angular/core';
import { loadStripe, Stripe } from '@stripe/stripe-js';
import { STRIPE_PUBLISHABLE_KEY } from '../config/stripe.config';

/**
 * Carrega o Stripe.js uma única vez e reaproveita a instância.
 */
@Injectable({ providedIn: 'root' })
export class StripeService {
  private stripePromise: Promise<Stripe | null> | null = null;

  async getStripe(): Promise<Stripe> {
    if (!this.stripePromise) {
      this.stripePromise = loadStripe(STRIPE_PUBLISHABLE_KEY);
    }

    let stripe: Stripe | null = null;
    try {
      stripe = await this.stripePromise;
    } catch {
      stripe = null;
    }

    if (!stripe) {
      this.stripePromise = null;
      throw new Error('Unable to load Stripe. Check your connection and the key in stripe.config.ts.');
    }

    return stripe;
  }
}