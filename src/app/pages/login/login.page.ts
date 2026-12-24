import { CommonModule } from '@angular/common';
import { Component } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { Router, RouterLink } from '@angular/router';
import {
  IonContent,
  IonInput,
  IonCheckbox,
  IonButton,
  IonSpinner,
  IonIcon
} from '@ionic/angular/standalone';
import { addIcons } from 'ionicons';
import { eyeOutline, eyeOffOutline } from 'ionicons/icons';
import { Preferences } from '@capacitor/preferences';
import { AuthService } from '../../core/auth.service';
import { PushService } from '../../core/push.service';
import { UserService } from '../../core/user.service';
import { hasAuthToken, clearAuthToken } from '../../core/auth-storage';

const REMEMBERED_EMAIL_KEY = 'remembered_email';

@Component({
  selector: 'app-login',
  standalone: true,
  imports: [
    CommonModule,
    FormsModule,
    RouterLink,
    IonContent,
    IonInput,
    IonCheckbox,
    IonButton,
      IonSpinner,
    IonIcon
  ],
  templateUrl: './login.page.html',
  styleUrls: ['./login.page.scss']
})
export class LoginPage {
  email = '';
  password = '';
  rememberMe = true;

  /** true enquanto confere se já existe uma sessão salva. */
  checkingSession = true;
  /** Mostra/esconde a senha digitada. */
  showPassword = false;

  loading = false;
  errorMessage = '';

  constructor(
    private router: Router,
    private authService: AuthService,
    private pushService: PushService,
    private userService: UserService
  ) {
    addIcons({ eyeOutline, eyeOffOutline });
  }

  /**
   * Toda vez que a tela de login aparece:
   * 1. Se já existe um token salvo e ele ainda vale, entra direto no app.
   * 2. Senão, mostra o formulário com o email lembrado.
   */
  async ionViewWillEnter() {
    this.errorMessage = '';
    this.password = '';

    if (hasAuthToken()) {
      try {
        await this.userService.me(true); // confere no servidor se o token ainda vale
        void this.pushService.init();
        this.router.navigateByUrl('/tabs/home', { replaceUrl: true });
        return;
      } catch {
        // Token expirado ou inválido: pede login de novo.
        clearAuthToken();
      }
    }

    const { value } = await Preferences.get({ key: REMEMBERED_EMAIL_KEY });
    if (value) {
      this.email = value;
    }
    this.checkingSession = false;
  }

  async signIn() {
    this.errorMessage = '';

    if (!this.email.trim() || !this.password) {
      this.errorMessage = 'Please enter your email and password.';
      return;
    }

    this.loading = true;
    try {
      await this.authService.login(this.email.trim(), this.password, this.rememberMe);

      if (this.rememberMe) {
        await Preferences.set({ key: REMEMBERED_EMAIL_KEY, value: this.email.trim() });
      } else {
        await Preferences.remove({ key: REMEMBERED_EMAIL_KEY });
      }

      this.password = '';
      void this.pushService.init();
      this.router.navigateByUrl('/tabs/home', { replaceUrl: true });
    } catch (err) {
      this.errorMessage = err instanceof Error ? err.message : 'Unable to sign in.';
    } finally {
      this.loading = false;
    }
  }
}
