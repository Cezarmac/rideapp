import { Injectable } from '@angular/core';
import { authRequest } from './api-request';
import { API_BASE_URL } from '../config/api.config';
import { getAuthToken } from './auth-storage';

export type DriverStatus = 'pending' | 'approved' | 'rejected';

export interface CurrentUser {
  id: number;
  name: string;
  email: string;
  phone: string | null;
  picture: string | null;
  /** true só quando o cadastro de motorista foi aprovado. */
  isDriver: boolean;
  driverStatus: DriverStatus | null;
  isAdmin: boolean;
  createdAt: string;
}

export interface BankAccount {
  hasAccount: boolean;
  /** Só os 4 últimos dígitos: o número inteiro nunca volta do servidor. */
  accountNumberLast4: string | null;
  routingNumber: string | null;
}

@Injectable({ providedIn: 'root' })
export class UserService {
  private cached: CurrentUser | null = null;

  /** Dados do usuário logado. Usa cache para não repetir a chamada a cada tela. */
  async me(forceReload = false): Promise<CurrentUser> {
    if (this.cached && !forceReload) {
      return this.cached;
    }
    const res = await authRequest<{ user: CurrentUser }>('/auth/me', 'GET');
    this.cached = res.user;
    return res.user;
  }

  /** Atualiza nome, email e (opcionalmente) a senha do usuário logado. */
  async updateProfile(payload: {
    name?: string;
    email?: string;
    phone?: string;
    currentPassword?: string;
    newPassword?: string;
  }): Promise<CurrentUser> {
    const res = await authRequest<{ user: CurrentUser }>('/profile', 'PUT', payload);
    this.cached = res.user;
    return res.user;
  }

  /** Envia a foto de perfil (data URL) e devolve o usuário já atualizado. */
  async uploadPicture(dataUrl: string): Promise<CurrentUser> {
    const res = await authRequest<{ fileName: string; user: CurrentUser }>('/profile/picture', 'POST', {
      image: dataUrl
    });
    this.cached = res.user;
    return res.user;
  }

  /**
   * URL para exibir a foto de perfil. A tag <img> não envia o header
   * Authorization, então o token vai na query string.
   */
  pictureUrl(fileName: string): string {
    return `${API_BASE_URL}/profile/picture/${fileName}?token=${getAuthToken() ?? ''}`;
  }

  /** Conta bancária para repasse (número da conta mascarado). */
  async getBankAccount(): Promise<BankAccount> {
    const res = await authRequest<{ bank: BankAccount }>('/profile/bank', 'GET');
    return res.bank;
  }

  /** Salva a conta bancária. Enviar os dois campos vazios apaga os dados. */
  async updateBankAccount(accountNumber: string, routingNumber: string): Promise<BankAccount> {
    const res = await authRequest<{ bank: BankAccount }>('/profile/bank', 'PUT', { accountNumber, routingNumber });
    return res.bank;
  }

  /** Chamado depois de mudar algo que afete o usuário (ex.: enviar o cadastro de motorista). */
  clearCache() {
    this.cached = null;
  }
}