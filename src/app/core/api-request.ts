import { API_BASE_URL } from '../config/api.config';
import { getAuthToken } from './auth-storage';

interface ApiErrorBody {
  statusMessage?: string;
  message?: string;
}

/**
 * Chamada autenticada à API (envia o JWT no header Authorization).
 * Compartilhada pelos serviços de cartões e pagamentos.
 */
export async function authRequest<T>(path: string, method: string, body?: unknown): Promise<T> {
  const token = getAuthToken();
  if (!token) {
    throw new Error('You need to be signed in.');
  }

  let response: Response;
  try {
    response = await fetch(`${API_BASE_URL}${path}`, {
      method,
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${token}`
      },
      body: body ? JSON.stringify(body) : undefined
    });
  } catch {
    throw new Error('Unable to connect to the API. Check that the server is running.');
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