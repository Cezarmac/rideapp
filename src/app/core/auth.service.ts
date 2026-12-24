import { Injectable } from '@angular/core';
import { API_BASE_URL } from '../config/api.config';
import { setAuthToken, clearAuthToken } from './auth-storage';

export interface AuthUser {
  id: number;
  name: string;
  email: string;
  phone: string | null;
  picture: string | null;
  isDriver: boolean;
  createdAt: string;
}

interface AuthResponse {
  token: string;
  user: AuthUser;
}

interface ApiErrorBody {
  statusMessage?: string;
  message?: string;
}

@Injectable({ providedIn: 'root' })
export class AuthService {
  async register(
    name: string,
    email: string,
    password: string,
    phone?: string,
    agreeToTerms = false
  ): Promise<AuthUser> {
    const res = await this.post<AuthResponse>('/auth/register', {
      name,
      email,
      password,
      phone,
      agreeToTerms
    });
    setAuthToken(res.token);
    return res.user;
  }

  /**
   * @param remember true = continua logado mesmo fechando o app.
   */
  async login(email: string, password: string, remember = true): Promise<AuthUser> {
    const res = await this.post<AuthResponse>('/auth/login', { email, password });
    setAuthToken(res.token, remember);
    return res.user;
  }

  async sendPasswordReset(email: string): Promise<void> {
    await this.post<{ ok: boolean }>('/auth/forgot-password', { email });
  }

  async resetPassword(email: string, code: string, password: string): Promise<AuthUser> {
    const res = await this.post<AuthResponse>('/auth/reset-password', { email, code, password });
    setAuthToken(res.token);
    return res.user;
  }

  /** Sai da conta: apaga o token salvo no aparelho. */
  logout(): void {
    clearAuthToken();
  }

  private async post<T>(path: string, body: unknown): Promise<T> {
    let response: Response;

    try {
      response = await fetch(`${API_BASE_URL}${path}`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(body)
      });
    } catch {
      throw new Error('Unable to connect to the API. Check that the server is running and the URL in api.config.ts.');
    }

    if (!response.ok) {
      let message = `Error ${response.status}`;
      try {
        const errorBody = (await response.json()) as ApiErrorBody;
        message = errorBody.statusMessage || errorBody.message || message;
      } catch {
        // response without a JSON body — keep the generic message
      }
      throw new Error(message);
    }

    return (await response.json()) as T;
  }
}
