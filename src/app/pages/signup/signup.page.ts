import { CommonModule } from '@angular/common';
import { Component } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { Router, RouterLink } from '@angular/router';
import {
  IonContent,
  IonInput,
  IonCheckbox,
  IonButton,
  IonIcon,
  NavController
} from '@ionic/angular/standalone';
import { addIcons } from 'ionicons';
import { arrowBackOutline } from 'ionicons/icons';
import { AuthService } from '../../core/auth.service';
import { PushService } from '../../core/push.service';

@Component({
  selector: 'app-signup',
  standalone: true,
  imports: [CommonModule, FormsModule, RouterLink, IonContent, IonInput, IonCheckbox, IonButton, IonIcon],
  templateUrl: './signup.page.html',
  styleUrls: ['./signup.page.scss']
})
export class SignupPage {
  firstName = '';
  lastName = '';
  email = '';
  phone = '';
  password = '';
  agreeToTerms = false;

  loading = false;
  errorMessage = '';

  constructor(
    private router: Router,
    private authService: AuthService,
    private pushService: PushService,
    private navCtrl: NavController
  ) {
    addIcons({ arrowBackOutline });
  }

  async signUp() {
    this.errorMessage = '';

    if (!this.firstName || !this.lastName || !this.email || !this.password) {
      this.errorMessage = 'Please fill in all required fields.';
      return;
    }

    if (!this.agreeToTerms) {
      this.errorMessage = 'You must agree to the terms of use.';
      return;
    }

    const fullName = `${this.firstName.trim()} ${this.lastName.trim()}`.trim();

    this.loading = true;
    try {
      await this.authService.register(fullName, this.email, this.password, this.phone, this.agreeToTerms);
      void this.pushService.init();
      this.router.navigateByUrl('/tabs/home');
    } catch (err) {
      this.errorMessage = err instanceof Error ? err.message : 'Unable to create your account.';
    } finally {
      this.loading = false;
    }
  }
   goBack() {
    this.navCtrl.navigateBack('/login');
  }
}