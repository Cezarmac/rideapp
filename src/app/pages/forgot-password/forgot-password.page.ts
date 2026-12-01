import { CommonModule } from '@angular/common';
import { Component, OnInit } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { Router, RouterLink } from '@angular/router';
import { IonContent, IonInput, IonButton } from '@ionic/angular/standalone';
import { Preferences } from '@capacitor/preferences';
import { AuthService } from '../../core/auth.service';

@Component({
  selector: 'app-forgot-password',
  standalone: true,
  imports: [CommonModule, FormsModule, RouterLink, IonContent, IonInput, IonButton],
  templateUrl: './forgot-password.page.html',
  styleUrls: ['../login/login.page.scss']
})
export class ForgotPasswordPage implements OnInit {
  email = '';
  loading = false;
  errorMessage = '';

  constructor(private authService: AuthService, private router: Router) {}

  async ngOnInit() {
    const { value } = await Preferences.get({ key: 'remembered_email' });
    if (value) this.email = value;
  }

  async sendReset() {
    this.errorMessage = '';
    const email = this.email.trim();
    if (!email) {
      this.errorMessage = 'Please enter your email.';
      return;
    }

    this.loading = true;
    try {
      await this.authService.sendPasswordReset(email);
      this.router.navigate(['/reset-password'], { queryParams: { email } });
    } catch (err) {
      this.errorMessage = err instanceof Error ? err.message : 'Unable to send reset code.';
    } finally {
      this.loading = false;
    }
  }
}
