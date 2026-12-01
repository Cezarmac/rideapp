import type { CapacitorConfig } from '@capacitor/cli';

const config: CapacitorConfig = {
  appId: 'com.rideforyou',
  appName: 'RideforYou',
  webDir: 'www',
  plugins: {
    FirebaseMessaging: {
      // Mostra a notificação no iOS mesmo com o app aberto.
      presentationOptions: ['badge', 'sound', 'alert']
    }
  }
};

export default config;
