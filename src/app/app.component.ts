import { Component } from '@angular/core';
import { IonApp, IonRouterOutlet } from '@ionic/angular/standalone';
import { PushService } from './core/push.service';
import { getAuthToken } from './core/auth-storage';

@Component({
  selector: 'app-root',
  standalone: true,
  imports: [IonApp, IonRouterOutlet],
  template: `
    <ion-app>
      <ion-router-outlet></ion-router-outlet>
    </ion-app>
  `
})
export class AppComponent {
  constructor(pushService: PushService) {
    // Se o usuário já está logado ao abrir o app, registra o aparelho para push.
    if (getAuthToken()) {
      void pushService.init();
    }
  }
}