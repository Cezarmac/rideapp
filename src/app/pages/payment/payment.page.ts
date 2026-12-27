import { CommonModule } from '@angular/common';
import { Component, OnInit } from '@angular/core';
import { Router, RouterLink } from '@angular/router';
import { IonContent, IonButton, IonButtons, IonBackButton } from '@ionic/angular/standalone';
import { RideRequestService } from '../../core/ride-request.service';
import { CardsService, Card } from '../../core/cards.service';
import { RidesService } from '../../core/rides.services';
import { StripeService } from '../../core/stripe.service';

@Component({
  selector: 'app-payment',
  standalone: true,
  imports: [CommonModule, RouterLink, IonContent, IonButton, IonButtons, IonBackButton],
  templateUrl: './payment.page.html',
  styleUrls: ['./payment.page.scss']
})
export class PaymentPage implements OnInit {
  estimatedValue = 0;
  /** Horário marcado (null = agora), para mostrar na tela se quiser. */
  scheduledAt: string | null = null;

  cards: Card[] = [];
  cardsLoading = true;
  cardsError = '';

  paying = false;
  payError = '';

  constructor(
    private router: Router,
    private rideRequestService: RideRequestService,
    private cardsService: CardsService,
    private ridesService: RidesService,
    private stripeService: StripeService
  ) {}

  async ngOnInit() {
    // Estimativa calculada em "Ask a Ride". O valor realmente cobrado é
    // recalculado pelo servidor a partir das coordenadas da corrida.
    const ride = this.rideRequestService.getRide();
    this.estimatedValue = ride?.estimateValue ?? 0;
    this.scheduledAt = ride?.scheduledAt ?? null;
    await this.loadCards();
  }

  async loadCards() {
    this.cardsLoading = true;
    this.cardsError = '';
    try {
      this.cards = await this.cardsService.list();
    } catch (err) {
      this.cardsError = err instanceof Error ? err.message : 'Unable to load your payment methods.';
    } finally {
      this.cardsLoading = false;
    }
  }

  get payEnabled(): boolean {
    return !this.cardsLoading && this.cards.length > 0 && !this.paying;
  }

  get selectedCard(): Card | null {
    return this.cards[0] ?? null;
  }

  back() {
    this.router.navigateByUrl('/ask-ride');
  }

  /**
   * Solicita a corrida: o servidor PRÉ-AUTORIZA o valor no cartão (fica
   * reservado) e avisa os motoristas próximos. A cobrança de fato só
   * acontece quando um motorista aceitar.
   */
  async pay() {
    const card = this.selectedCard;
    if (!this.payEnabled || !card) {
      return;
    }

    const ride = this.rideRequestService.getRide();
    if (!ride) {
      this.payError = 'Ride details are missing. Go back and confirm your ride again.';
      return;
    }

    this.paying = true;
    this.payError = '';
    try {
      const result = await this.ridesService.create({
        paymentMethodId: card.id,
        pickup: ride.pickup,
        destination: ride.destination,
        pickupAddress: ride.pickupAddress,
        destinationAddress: ride.destinationAddress,
        mode: ride.mode,
        scheduledAt: ride.scheduledAt
      });

      // O banco pode exigir autenticação 3D Secure: o Stripe.js abre a janela
      // de confirmação; depois avisamos o servidor para liberar a corrida.
      if (result.paymentStatus === 'requires_action' && result.clientSecret) {
        const stripe = await this.stripeService.getStripe();
        const action = await stripe.handleNextAction({ clientSecret: result.clientSecret });
        if (action.error) {
          this.payError = action.error.message ?? 'Payment authentication failed.';
          await this.ridesService.cancel(result.ride.id).catch(() => undefined);
          return;
        }
        await this.ridesService.confirmPayment(result.ride.id);
      }

      this.rideRequestService.clear();
      this.router.navigate(['/tabs/ride'], { queryParams: { view: 'confirmed', requested: '1' } });
    } catch (err) {
      this.payError = err instanceof Error ? err.message : 'Unable to request the ride.';
    } finally {
      this.paying = false;
    }
  }
}
