import AsyncStorage from "@react-native-async-storage/async-storage";
import { getApp, getApps, initializeApp } from "firebase/app";
import * as FirebaseAuth from "firebase/auth";
import { Platform } from "react-native";

// These identify the Firebase project and are safe to ship. All secrets live in the API.
const config = {
  apiKey: process.env.EXPO_PUBLIC_FIREBASE_API_KEY ?? "",
  authDomain: process.env.EXPO_PUBLIC_FIREBASE_AUTH_DOMAIN,
  projectId: process.env.EXPO_PUBLIC_FIREBASE_PROJECT_ID,
  appId: process.env.EXPO_PUBLIC_FIREBASE_APP_ID,
};
export const isConfigured = !!config.apiKey && !!config.projectId;

// Metro loads Firebase's React Native build, which exports this; its published types leave it out.
type Persistence = (storage: typeof AsyncStorage) => FirebaseAuth.Persistence;
const { getReactNativePersistence } = FirebaseAuth as unknown as { getReactNativePersistence: Persistence };

function create(): FirebaseAuth.Auth {
  const existing = getApps().length > 0;
  const app = existing ? getApp() : initializeApp(config);
  const auth =
    Platform.OS === "web" || existing ? FirebaseAuth.getAuth(app) : FirebaseAuth.initializeAuth(app, { persistence: getReactNativePersistence(AsyncStorage) });
  const emulator = process.env.EXPO_PUBLIC_AUTH_EMULATOR_HOST;
  if (emulator && !existing) FirebaseAuth.connectAuthEmulator(auth, `http://${emulator}`, { disableWarnings: true });
  return auth;
}
export const auth = isConfigured ? create() : null;
