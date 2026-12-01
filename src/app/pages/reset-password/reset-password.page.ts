import { CommonModule } from '@angular/common';
import { Component, OnInit } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { ActivatedRoute, Router, RouterLink } from '@angular/router';
import { IonContent, IonInput, IonButton } from '@ionic/angular/standalone';
import { AuthService } from '../../core/auth.service';
import { PushService } from '../../core/push.service';

@Component({
  selector: 'app-reset-password',
  standalone: true,
  imports: [CommonModule, FormsModule, RouterLink, IonContent, IonInput, IonButton],
  templateUrl: './reset-password.page.html',
  styleUrls: ['../login/login.page.scss']
})
export class ResetPasswordPage implements OnInit {
  email = '';
  code = '';
  password = '';
  confirmPassword = '';

  loading = false;
  resending = false;
  errorMessage = '';
  infoMessage = '';

  constructor(
    private route: ActivatedRoute,
    private router: Router,
    private authService: AuthService,
    private pushService: PushService
  ) {}

  ngOnInit() {
    this.email = this.route.snapshot.queryParamMap.get('email') ?? '';
    if (!this.email) this.router.navigateByUrl('/forgot-password');
  }

  async resetPassword() {
    this.errorMessage = '';
    this.infoMessage = '';

    if (!/^\d{6}$/.test(this.code.trim())) {
      this.errorMessage = 'Enter the 6-digit code sent to your email.';
      return;
    }
    if (this.password.length < 8) {
      this.errorMessage = 'Password must be at least 8 characters long.';
      return;
    }
    if (this.password !== this.confirmPassword) {
      this.errorMessage = 'Passwords do not match.';
      return;
    }

    this.loading = true;
    try {
      await this.authService.resetPassword(this.email, this.code.trim(), this.password);
      void this.pushService.init();
      this.router.navigateByUrl('/tabs/home', { replaceUrl: true });
    } catch (err) {
      this.errorMessage = err instanceof Error ? err.message : 'Unable to reset password.';
    } finally {
      this.loading = false;
    }
  }

  async resendCode() {
    this.errorMessage = '';
    this.infoMessage = '';
    this.resending = true;
    try {
      await this.authService.sendPasswordReset(this.email);
      this.infoMessage = 'A new code has been sent.';
    } catch (err) {
      this.errorMessage = err instanceof Error ? err.message : 'Unable to resend code.';
    } finally {
      this.resending = false;
    }
  }
}
