import { Injectable } from '@angular/core';
import { API_BASE_URL } from '../config/api.config';
import { getAuthToken } from './auth-storage';

export interface ChatMessage {
  id: number;
  content: string;
  mine: boolean;
  createdAt: string;
  read: boolean;
}

export interface ChatState {
  rideStatus: string;
  role: 'passenger' | 'driver';
  canSend: boolean;
  otherUser: { name: string; picture: string | null } | null;
  messages: ChatMessage[];
}

export const MAX_MESSAGE_LENGTH = 500;

@Injectable({ providedIn: 'root' })
export class ChatService {
  /** Busca as mensagens. Com `afterId`, só as mais novas que ele. */
  getMessages(rideId: number, afterId = 0): Promise<ChatState> {
    return this.request<ChatState>('GET', `/rides/${rideId}/messages?after=${afterId}`);
  }

  sendMessage(rideId: number, content: string): Promise<ChatMessage> {
    return this.request<ChatMessage>('POST', `/rides/${rideId}/messages`, { content });
  }

  private async request<T>(method: 'GET' | 'POST', path: string, body?: unknown): Promise<T> {
    const token = getAuthToken();
    if (!token) {
      throw new Error('You need to sign in again.');
    }

    let response: Response;
    try {
      response = await fetch(`${API_BASE_URL}${path}`, {
        method,
        headers: {
          Authorization: `Bearer ${token}`,
          ...(body ? { 'Content-Type': 'application/json' } : {})
        },
        body: body ? JSON.stringify(body) : undefined
      });
    } catch {
      throw new Error('Unable to connect to the API.');
    }

    if (!response.ok) {
      let message = `Error ${response.status}`;
      try {
        const errorBody = (await response.json()) as { statusMessage?: string; message?: string };
        message = errorBody.statusMessage || errorBody.message || message;
      } catch {
        // sem corpo JSON
      }
      throw new Error(message);
    }

    return (await response.json()) as T;
  }
}
