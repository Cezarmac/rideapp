import { CommonModule } from '@angular/common';
import { Component, OnInit } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { Router, RouterLink } from '@angular/router';
import {
  IonContent,
  IonInput,
  IonCheckbox,
  IonButton
} from '@ionic/angular/standalone';
import { Preferences } from '@capacitor/preferences';
import { AuthService } from '../../core/auth.service';
import { PushService } from '../../core/push.service';

const REMEMBERED_EMAIL_KEY = 'remembered_email';

@Component({
  selector: 'app-login',
  standalone: true,
  imports: [CommonModule, FormsModule, RouterLink, IonContent, IonInput, IonCheckbox, IonButton],
  templateUrl: './login.page.html',
  styleUrls: ['./login.page.scss']
})
export class LoginPage implements OnInit {
  email = '';
  password = '';
  rememberMe = false;

  loading = false;
  errorMessage = '';

  constructor(
    private router: Router,
    private authService: AuthService,
    private pushService: PushService
  ) {}

  async ngOnInit() {
    const { value } = await Preferences.get({ key: REMEMBERED_EMAIL_KEY });
    if (value) {
      this.email = value;
      this.rememberMe = true;
    }
  }

  async signIn() {
    this.errorMessage = '';

    if (!this.email || !this.password) {
      this.errorMessage = 'Please enter your email and password.';
      return;
    }

    this.loading = true;
    try {
      await this.authService.login(this.email, this.password);

      if (this.rememberMe) {
        await Preferences.set({ key: REMEMBERED_EMAIL_KEY, value: this.email.trim() });
      } else {
        await Preferences.remove({ key: REMEMBERED_EMAIL_KEY });
      }

      this.password = '';
      void this.pushService.init();
      this.router.navigateByUrl('/tabs/home');
    } catch (err) {
      this.errorMessage = err instanceof Error ? err.message : 'Unable to sign in.';
    } finally {
      this.loading = false;
    }
  }
}