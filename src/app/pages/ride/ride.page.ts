import { CommonModule } from '@angular/common';
import { Component } from '@angular/core';
import { ActivatedRoute, Router } from '@angular/router';
import { IonContent, IonIcon } from '@ionic/angular/standalone';
import { addIcons } from 'ionicons';
import { chatbubbleEllipsesOutline } from 'ionicons/icons';
import { Ride, RideStatus, RidesService } from '../../core/rides.services';
import { UserService } from '../../core/user.service';

type RideView = 'confirmed' | 'accept';

const STATUS_LABELS: Record<RideStatus, string> = {
  pending_payment: 'Awaiting payment',
  requested: 'Waiting for a driver',
  accepted: 'Accepted',
  canceled: 'Canceled',
  payment_failed: 'Payment failed'
};

@Component({
  selector: 'app-ride',
  standalone: true,
  imports: [CommonModule, IonContent, IonIcon],
  templateUrl: './ride.page.html',
  styleUrls: ['./ride.page.scss']
})
export class RidePage {
  view: RideView = 'confirmed';
  showRequestedBanner = false;

  myRides: Ride[] = [];
  myRidesLoading = false;
  myRidesError = '';

  availableRides: Ride[] = [];
  availableLoading = false;
  availableError = '';

  actionError = '';
  busyRideId: number | null = null;

  /** Só motoristas APROVADOS veem a aba "Accept a Ride". */
  isDriver = false;

  constructor(
    private route: ActivatedRoute,
    private router: Router,
    private ridesService: RidesService,
    private userService: UserService
  ) {
    addIcons({ chatbubbleEllipsesOutline });
  }

  /**
   * Chamado pelo Ionic toda vez que a aba aparece (inclusive ao voltar para
   * ela), então a lista está sempre atualizada.
   */
  async ionViewWillEnter() {
    const params = this.route.snapshot.queryParamMap;
    const view = params.get('view');
    if (view === 'accept' || view === 'confirmed') {
      this.view = view;
    }
    this.showRequestedBanner = params.get('requested') === '1';

    await this.loadUser();
    if (!this.isDriver) {
      this.view = 'confirmed';
    }

    this.refresh();
  }

  private async loadUser() {
    try {
      const user = await this.userService.me(true);
      this.isDriver = user.isDriver;
    } catch {
      this.isDriver = false;
    }
  }

  setView(view: RideView) {
    this.view = view;
    this.actionError = '';
    this.refresh();
  }

  refresh() {
    if (this.view === 'confirmed') {
      void this.loadMyRides();
    } else {
      void this.loadAvailableRides();
    }
  }

  async loadMyRides() {
    this.myRidesLoading = true;
    this.myRidesError = '';
    try {
      const rides = await this.ridesService.mine();
      this.myRides = this.sortAcceptedFirst(rides);
    } catch (err) {
      this.myRidesError = err instanceof Error ? err.message : 'Unable to load your rides.';
    } finally {
      this.myRidesLoading = false;
    }
  }

  /** Corridas aceitas (ativas) primeiro; o resto mantém a ordem do servidor (mais recentes primeiro). */
  private sortAcceptedFirst(rides: Ride[]): Ride[] {
    const accepted = rides.filter((r) => r.status === 'accepted');
    const others = rides.filter((r) => r.status !== 'accepted');
    return [...accepted, ...others];
  }

  async loadAvailableRides() {
    this.availableLoading = true;
    this.availableError = '';
    try {
      this.availableRides = await this.ridesService.available();
    } catch (err) {
      // Ex.: usuário não é motorista ou não cadastrou o endereço de casa.
      this.availableRides = [];
      this.availableError = err instanceof Error ? err.message : 'Unable to load ride requests.';
    } finally {
      this.availableLoading = false;
    }
  }

  async accept(ride: Ride) {
    this.busyRideId = ride.id;
    this.actionError = '';
    try {
      await this.ridesService.accept(ride.id);
      this.showRequestedBanner = false;
      this.view = 'confirmed';
      await this.loadMyRides();
    } catch (err) {
      this.actionError = err instanceof Error ? err.message : 'Unable to accept this ride.';
      await this.loadAvailableRides();
    } finally {
      this.busyRideId = null;
    }
  }

  async cancel(ride: Ride) {
    this.busyRideId = ride.id;
    this.actionError = '';
    try {
      await this.ridesService.cancel(ride.id);
      this.showRequestedBanner = false;
      await this.loadMyRides();
    } catch (err) {
      this.actionError = err instanceof Error ? err.message : 'Unable to cancel this ride.';
    } finally {
      this.busyRideId = null;
    }
  }

  openChat(ride: Ride) {
    this.router.navigate(['/rides', ride.id, 'chat']);
  }

  isActive(ride: Ride): boolean {
    return ride.status === 'accepted';
  }

  /** Texto do destaque da corrida aceita, conforme o papel do usuário. */
  activeLabel(ride: Ride): string {
    return ride.role === 'driver'
      ? 'You accepted this ride. Talk to your passenger.'
      : 'A driver accepted your ride. Talk to your driver.';
  }

  canCancel(ride: Ride): boolean {
    return ride.role === 'passenger' && (ride.status === 'requested' || ride.status === 'pending_payment');
  }

  statusLabel(status: RideStatus): string {
    return STATUS_LABELS[status] ?? status;
  }
}