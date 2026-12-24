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
import { arrowBackOutline, eyeOutline, eyeOffOutline } from 'ionicons/icons';
import { Preferences } from '@capacitor/preferences';
import { AuthService } from '../../core/auth.service';
import { PushService } from '../../core/push.service';

@Component({
  selector: 'app-signup',
  standalone: true,
  imports: [
    CommonModule,
    FormsModule,
    RouterLink,
    IonContent,
    IonInput,
    IonCheckbox,
    IonButton,
    IonIcon
  ],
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

  /** Mostra/esconde a senha digitada. */
  showPassword = false;

  loading = false;
  errorMessage = '';

  constructor(
    private router: Router,
    private navCtrl: NavController,
    private authService: AuthService,
    private pushService: PushService
  ) {
    addIcons({ arrowBackOutline, eyeOutline, eyeOffOutline });
  }

  goBack() {
    this.navCtrl.navigateBack('/login');
  }

  async signUp() {
    this.errorMessage = '';

    const firstName = this.firstName.trim();
    const lastName = this.lastName.trim();
    const email = this.email.trim();
    const phone = this.phone.trim();

    if (!firstName || !lastName || !email || !phone || !this.password) {
      this.errorMessage = 'Please fill in all fields.';
      return;
    }
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
      this.errorMessage = 'Please enter a valid email address.';
      return;
    }
    if (this.password.length < 8) {
      this.errorMessage = 'Password must be at least 8 characters long.';
      return;
    }
    if (!this.agreeToTerms) {
      this.errorMessage = 'You need to agree with the terms of use.';
      return;
    }

    this.loading = true;
    try {
      // O cadastro já faz login e deixa a sessão salva no aparelho.
      await this.authService.register(`${firstName} ${lastName}`, email, this.password, phone, true);
      await Preferences.set({ key: 'remembered_email', value: email });

      this.password = '';
      void this.pushService.init();
      this.router.navigateByUrl('/tabs/home', { replaceUrl: true });
    } catch (err) {
      this.errorMessage = err instanceof Error ? err.message : 'Unable to create your account.';
    } finally {
      this.loading = false;
    }
  }
}
