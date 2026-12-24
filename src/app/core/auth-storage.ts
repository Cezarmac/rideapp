const TOKEN_KEY = 'ride_auth_token';

/**
 * O token de login fica salvo no aparelho:
 * - "Remember me" marcado  → localStorage (continua logado ao fechar o app)
 * - "Remember me" desmarcado → sessionStorage (sai quando o app é fechado)
 *
 * A senha NUNCA é guardada, só o token que o servidor devolve no login.
 */

export function getAuthToken(): string | null {
  return localStorage.getItem(TOKEN_KEY) ?? sessionStorage.getItem(TOKEN_KEY);
}

export function setAuthToken(token: string, persistent = true): void {
  clearAuthToken();
  if (persistent) {
    localStorage.setItem(TOKEN_KEY, token);
  } else {
    sessionStorage.setItem(TOKEN_KEY, token);
  }
}

export function clearAuthToken(): void {
  localStorage.removeItem(TOKEN_KEY);
  sessionStorage.removeItem(TOKEN_KEY);
}

export function hasAuthToken(): boolean {
  return !!getAuthToken();
}
