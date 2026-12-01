import { CommonModule } from '@angular/common';
import { Component, ViewChild } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { ActivatedRoute } from '@angular/router';
import {
  IonContent,
  IonHeader,
  IonToolbar,
  IonTitle,
  IonButtons,
  IonBackButton,
  IonFooter,
  IonIcon
} from '@ionic/angular/standalone';
import { addIcons } from 'ionicons';
import { sendOutline, lockClosedOutline } from 'ionicons/icons';
import { ChatService, ChatMessage, MAX_MESSAGE_LENGTH } from '../../core/chat.service';

const POLL_INTERVAL_MS = 3000;

@Component({
  selector: 'app-ride-chat',
  standalone: true,
  imports: [
    CommonModule,
    FormsModule,
    IonContent,
    IonHeader,
    IonToolbar,
    IonTitle,
    IonButtons,
    IonBackButton,
    IonFooter,
    IonIcon
  ],
  templateUrl: './ride-chat.page.html',
  styleUrls: ['./ride-chat.page.scss']
})
export class RideChatPage {
  @ViewChild(IonContent) content?: IonContent;

  rideId = 0;
  messages: ChatMessage[] = [];
  otherName = '';
  role: 'passenger' | 'driver' = 'passenger';
  canSend = false;

  draft = '';
  readonly maxLength = MAX_MESSAGE_LENGTH;

  loading = true;
  sending = false;
  errorMessage = '';

  private pollTimer?: ReturnType<typeof setInterval>;
  private polling = false;

  constructor(private route: ActivatedRoute, private chatService: ChatService) {
    addIcons({ sendOutline, lockClosedOutline });
  }

  get lastId(): number {
    return this.messages.length ? this.messages[this.messages.length - 1].id : 0;
  }

  get title(): string {
    if (this.otherName) return this.otherName.split(' ')[0];
    return this.role === 'driver' ? 'Passenger' : 'Driver';
  }

  async ionViewWillEnter() {
    this.rideId = Number(this.route.snapshot.paramMap.get('id'));
    this.messages = [];
    this.loading = true;
    this.errorMessage = '';

    await this.loadMessages(true);
    this.loading = false;

    // Busca mensagens novas enquanto a tela estiver aberta.
    this.pollTimer = setInterval(() => this.loadMessages(false), POLL_INTERVAL_MS);
  }

  ionViewWillLeave() {
    clearInterval(this.pollTimer);
  }

  private async loadMessages(initial: boolean) {
    if (this.polling) return;
    this.polling = true;

    try {
      const state = await this.chatService.getMessages(this.rideId, initial ? 0 : this.lastId);

      this.canSend = state.canSend;
      this.role = state.role;
      this.otherName = state.otherUser?.name ?? '';

      const known = new Set(this.messages.map((m) => m.id));
      const fresh = state.messages.filter((m) => !known.has(m.id));

      if (fresh.length) {
        this.messages = [...this.messages, ...fresh];
        this.scrollToBottom(!initial);
      }

      if (initial) this.errorMessage = '';
    } catch (err) {
      // No polling, não poluir a tela a cada 3s; só na carga inicial.
      if (initial) {
        this.errorMessage = err instanceof Error ? err.message : 'Unable to load messages.';
      } else {
        console.warn('Chat poll failed:', err);
      }
    } finally {
      this.polling = false;
    }
  }

  async send() {
    const text = this.draft.trim();
    if (!text || this.sending || !this.canSend) return;

    this.sending = true;
    this.errorMessage = '';
    try {
      const msg = await this.chatService.sendMessage(this.rideId, text);
      this.draft = '';
      if (!this.messages.some((m) => m.id === msg.id)) {
        this.messages = [...this.messages, msg];
      }
      this.scrollToBottom(true);
    } catch (err) {
      this.errorMessage = err instanceof Error ? err.message : 'Unable to send message.';
    } finally {
      this.sending = false;
    }
  }

  onKeydown(event: KeyboardEvent) {
    // Enter envia; Shift+Enter quebra linha.
    if (event.key === 'Enter' && !event.shiftKey) {
      event.preventDefault();
      this.send();
    }
  }

  /** Mostra a data quando muda o dia entre mensagens. */
  showDateDivider(index: number): boolean {
    if (index === 0) return true;
    const prev = new Date(this.messages[index - 1].createdAt);
    const curr = new Date(this.messages[index].createdAt);
    return prev.toDateString() !== curr.toDateString();
  }

  trackById(_: number, m: ChatMessage) {
    return m.id;
  }

  private scrollToBottom(animated: boolean) {
    setTimeout(() => this.content?.scrollToBottom(animated ? 200 : 0), 50);
  }
}
