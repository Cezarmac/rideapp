import { Routes } from '@angular/router';

export const routes: Routes = [
  {
    path: '',
    redirectTo: 'login',
    pathMatch: 'full'
  },
  {
    path: 'login',
    loadComponent: () => import('./pages/login/login.page').then((m) => m.LoginPage)
  },
  {
    path: 'signup',
    loadComponent: () => import('./pages/signup/signup.page').then((m) => m.SignupPage)
  },
  {
    path: 'ask-ride',
    loadComponent: () => import('./pages/ask-ride/ask-ride.page').then((m) => m.AskRidePage)
  },
  {
    path: 'payment',
    loadComponent: () => import('./pages/payment/payment.page').then((m) => m.PaymentPage)
  },
  { path: 'rides/:id/chat', loadComponent: () => import('./pages/ride-chat/ride-chat.page').then(m => m.RideChatPage) },
  { path: 'forgot-password', loadComponent: () => import('./pages/forgot-password/forgot-password.page').then(m => m.ForgotPasswordPage) },
  { path: 'reset-password', loadComponent: () => import('./pages/reset-password/reset-password.page').then(m => m.ResetPasswordPage) },
  { path: 'give-ride', loadComponent: () => import('./pages/give-ride/give-ride.page').then(m => m.GiveRidePage) },
  {
    path: 'tabs',
    loadComponent: () => import('./tabs/tabs.page').then((m) => m.TabsPage),
    children: [
      {
        path: 'home',
        loadComponent: () => import('./pages/home/home.page').then((m) => m.HomePage)
      },
      {
        path: 'ride',
        loadComponent: () => import('./pages/ride/ride.page').then((m) => m.RidePage)
      },
      {
        path: 'receipts',
        loadComponent: () => import('./pages/receipts/receipts.page').then((m) => m.ReceiptsPage)
      },
      {
        path: 'profile',
        loadComponent: () => import('./pages/profile/profile.page').then((m) => m.ProfilePage)
      },
      {
        path: '',
        redirectTo: 'home',
        pathMatch: 'full'
      }
    ]
  }
];
