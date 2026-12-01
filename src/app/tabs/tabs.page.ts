import { Component } from '@angular/core';
import { Router } from '@angular/router';
import {
  IonTabs,
  IonTabBar,
  IonTabButton,
  IonIcon,
  IonLabel
} from '@ionic/angular/standalone';
import { addIcons } from 'ionicons';
import {
  home,
  homeOutline,
  carSport,
  carSportOutline,
  receipt,
  receiptOutline,
  person,
  personOutline,
  logOut,
  logOutOutline
} from 'ionicons/icons';
import { PushService } from '../core/push.service';
import { clearAuthToken } from '../core/auth-storage';

@Component({
  selector: 'app-tabs',
  standalone: true,
  imports: [IonTabs, IonTabBar, IonTabButton, IonIcon, IonLabel],
  templateUrl: './tabs.page.html',
  styleUrls: ['./tabs.page.scss']
})
export class TabsPage {
  constructor(private router: Router, private pushService: PushService) {
    addIcons({
      home,
      homeOutline,
      carSport,
      carSportOutline,
      receipt,
      receiptOutline,
      person,
      personOutline,
      logOut,
      logOutOutline
    });
  }

  async logout() {
    // Primeiro remove o aparelho do push (precisa do login ainda válido),
    // depois apaga o token de login.
    await this.pushService.unregister();
    clearAuthToken();
    this.router.navigateByUrl('/login');
  }
}