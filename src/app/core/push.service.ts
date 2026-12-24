import { Injectable, NgZone } from '@angular/core';
import { Router } from '@angular/router';
import { Capacitor, PluginListenerHandle } from '@capacitor/core';
import { FirebaseMessaging } from '@capacitor-firebase/messaging';
import { authRequest } from './api-request';

/**
 * Notificações push (Firebase Cloud Messaging) no iOS e Android.
 * No navegador (ionic serve) não faz nada — push só funciona no app nativo.
 */
@Injectable({ providedIn: 'root' })
export class PushService {
  private currentToken: string | null = null;
  private listeners: PluginListenerHandle[] = [];
  private initialized = false;

  constructor(private router: Router, private zone: NgZone) {}

  /** Chamado após o login (e ao abrir o app já logado). */
  async init(): Promise<void> {
    if (!Capacitor.isNativePlatform() || this.initialized) {
      return;
    }
    this.initialized = true;

    try {
      let permission = await FirebaseMessaging.checkPermissions();
      if (permission.receive === 'prompt' || permission.receive === 'prompt-with-rationale') {
        permission = await FirebaseMessaging.requestPermissions();
      }
      if (permission.receive !== 'granted') {
        return; // usuário recusou as notificações
      }

      await this.addListeners();
      const { token } = await FirebaseMessaging.getToken();
      await this.registerToken(token);
    } catch (err) {
      console.error('[push] Failed to initialize push notifications:', err);
      this.initialized = false;
    }
  }

  /** Chamado no logout: o aparelho deixa de receber push desta conta. */
  async unregister(): Promise<void> {
    if (!Capacitor.isNativePlatform()) {
      return;
    }

    try {
      if (this.currentToken) {
        await authRequest('/devices', 'DELETE', { token: this.currentToken });
      }
    } catch {
      // se falhar, o servidor limpa tokens inválidos no próximo envio
    }

    try {
      await FirebaseMessaging.deleteToken();
    } catch {
      // ignora
    }

    for (const listener of this.listeners) {
      await listener.remove();
    }
    this.listeners = [];
    this.currentToken = null;
    this.initialized = false;
  }

  private async registerToken(token: string) {
    if (!token) {
      return;
    }
    this.currentToken = token;
    await authRequest('/devices', 'POST', { token, platform: Capacitor.getPlatform() });
  }

  private async addListeners() {
    // O Firebase pode trocar o token a qualquer momento.
    this.listeners.push(
      await FirebaseMessaging.addListener('tokenReceived', (event) => {
        this.registerToken(event.token).catch((err) => console.error('[push] Failed to update token:', err));
      })
    );

    // Usuário tocou na notificação: abre a tela certa.
    this.listeners.push(
      await FirebaseMessaging.addListener('notificationActionPerformed', (event) => {
        const data = (event.notification.data ?? {}) as Record<string, string>;
        this.zone.run(() => this.openFromNotification(data));
      })
    );
  }

  /** Decide para onde ir conforme o tipo da notificação. */
  private openFromNotification(data: Record<string, string>) {
    const type = data['type'];
    const rideId = Number(data['rideId']);

    // Mensagem nova no chat: abre a conversa daquela corrida.
    if (type === 'chat_message' && Number.isInteger(rideId) && rideId > 0) {
      this.router.navigate(['/rides', rideId, 'chat']);
      return;
    }

    // Pedido de corrida novo (para motoristas) ou outras atualizações da corrida.
    const view = type === 'ride_requested' ? 'accept' : 'confirmed';
    this.router.navigate(['/tabs/ride'], { queryParams: { view } });
  }
}
