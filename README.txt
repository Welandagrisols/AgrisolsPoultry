AGRISOLS LAYER MANAGER (React Native, Expo)

Preview on your phone (no printing):
  npm install
  npx expo start --tunnel          scan the QR code with the Expo Go app

Build the installable APK, including Sunmi printing (free Expo account):
  npm install
  npm install -g eas-cli
  eas login
  eas build -p android --profile preview
When it finishes, open the link EAS prints on the phone and install the APK.

Supabase details are in src/config.ts (anon key only, never service_role).
