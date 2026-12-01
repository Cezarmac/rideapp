# Ride — front-end (Ionic 7 + Angular, standalone)

Front-end only, sem backend ainda. Duas telas prontas, batendo com o mockup:

- **Login** (`src/app/pages/login`) — tela "Sign in" com Email, Password, "Remember me", botão "Sign In" azul, links "Forgot password?" e "Don't have an account? Sign Up", e rodapé de copyright.
- **Home do motorista** (`src/app/pages/home`, dentro de `src/app/tabs`) — toolbar roxa "Driver", busca de localização, área de mapa (placeholder), cartões "Ask for a ride" / "Give a ride", e tab bar inferior com Home / Ride / Receipts / Profile / Logout.

## Como rodar

```bash
npm install
npm start        # abre em http://localhost:4200
```

Ou, com a CLI do Ionic instalada globalmente:

```bash
npm install -g @ionic/cli
ionic serve
```

## Estrutura

```
src/app/
  app.component.ts       -> shell raiz (<ion-router-outlet>)
  app.routes.ts           -> rotas (login -> tabs/home, ride, receipts, profile)
  pages/login/            -> tela de login
  tabs/                   -> shell de tabs (bottom tab bar)
  pages/home/             -> home do motorista
  pages/ride/             -> placeholder
  pages/receipts/         -> placeholder
  pages/profile/          -> placeholder
```

## Próximos passos sugeridos

- Ligar "Sign In" a um serviço de autenticação real (hoje só navega para `/tabs/home`).
- Trocar o `.map-placeholder` por um mapa real (Google Maps, Mapbox ou Capacitor plugin).
- Implementar as telas de Ride, Receipts e Profile.
- Adicionar validação de formulário (email/senha) no login.
