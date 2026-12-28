import Constants, { ExecutionEnvironment } from "expo-constants";
import {
  createUserWithEmailAndPassword, GoogleAuthProvider, onAuthStateChanged, sendPasswordResetEmail, signInWithCredential, signInWithEmailAndPassword, signInWithPopup, signOut as firebaseSignOut, updateProfile, type User,
} from "firebase/auth";
import { createContext, useContext, useEffect, useMemo, useState, type ReactNode } from "react";
import { Platform } from "react-native";
import { api } from "./api";
import { auth } from "./firebase";
import { clearReminders, forgetDevice } from "./notifications";
import { queryClient } from "./queries";

const webClientId = process.env.EXPO_PUBLIC_GOOGLE_WEB_CLIENT_ID;
/** On phones, Google sign-in uses native code that Expo Go does not include, so it needs a development or store build. */
const nativeGoogle = Platform.OS !== "web" && Constants.executionEnvironment !== ExecutionEnvironment.StoreClient && !!webClientId;
/** Browsers use a Google pop-up instead, which needs no extra setup in the app. */
export const googleAvailable = Platform.OS === "web" || nativeGoogle;
// Loaded on demand because importing it crashes Expo Go.
// eslint-disable-next-line @typescript-eslint/no-require-imports
const google = () => require("@react-native-google-signin/google-signin") as typeof import("@react-native-google-signin/google-signin");

interface AuthValue {
  user: User | null;
  ready: boolean;
  signIn(email: string, password: string): Promise<void>;
  signUp(name: string, email: string, password: string): Promise<void>;
  /** False when the person closed the Google window. */
  signInWithGoogle(): Promise<boolean>;
  resetPassword(email: string): Promise<void>;
  signOut(): Promise<void>;
}
const Context = createContext<AuthValue | null>(null);

export function AuthProvider({ children }: { children: ReactNode }) {
  const [user, setUser] = useState<User | null>(null);
  const [ready, setReady] = useState(!auth);
  useEffect(() => {
    if (!auth) return;
    return onAuthStateChanged(auth, (u) => {
      setUser(u);
      setReady(true);
    });
  }, []);
  const value = useMemo<AuthValue>(() => ({
    user,
    ready,
    async signIn(email, password) {
      await signInWithEmailAndPassword(auth!, email.trim(), password);
    },
    async signUp(name, email, password) {
      const { user: created } = await createUserWithEmailAndPassword(auth!, email.trim(), password);
      await updateProfile(created, { displayName: name.trim() });
      await api("PATCH", "/users/me", { displayName: name.trim() }).catch(() => {}); // The name can be set later; the account exists.
      queryClient.invalidateQueries();
    },
    async signInWithGoogle() {
      if (Platform.OS === "web") {
        const provider = new GoogleAuthProvider();
        provider.setCustomParameters({ prompt: "select_account" });
        try {
          await signInWithPopup(auth!, provider);
          return true;
        } catch (e) {
          if (["auth/popup-closed-by-user", "auth/cancelled-popup-request"].includes((e as { code?: string }).code ?? "")) return false;
          throw e;
        }
      }
      const { GoogleSignin } = google();
      GoogleSignin.configure({ webClientId, iosClientId: process.env.EXPO_PUBLIC_GOOGLE_IOS_CLIENT_ID });
      await GoogleSignin.hasPlayServices();
      const res = await GoogleSignin.signIn();
      if (res.type !== "success") return false;
      await signInWithCredential(auth!, GoogleAuthProvider.credential(res.data.idToken));
      return true;
    },
    async resetPassword(email) {
      await sendPasswordResetEmail(auth!, email.trim());
    },
    async signOut() {
      // The next person to use this phone shouldn't get this reader's messages.
      await Promise.all([forgetDevice(), clearReminders()]);
      if (nativeGoogle) await google().GoogleSignin.signOut().catch(() => {});
      await firebaseSignOut(auth!);
      queryClient.clear();
    },
  }), [user, ready]);
  return <Context.Provider value={value}>{children}</Context.Provider>;
}
export function useAuth() {
  const value = useContext(Context);
  if (!value) throw new Error("useAuth must be used inside AuthProvider");
  return value;
}

export function authMessage(e: unknown): string {
  switch ((e as { code?: string })?.code) {
    case "auth/invalid-credential":
    case "auth/wrong-password":
    case "auth/user-not-found": return "That email and password don't match an account.";
    case "auth/email-already-in-use": return "There's already an account with that email. Sign in instead.";
    case "auth/invalid-email": return "Enter a valid email address.";
    case "auth/weak-password":
    case "auth/password-does-not-meet-requirements": return "Choose a longer password, with at least 6 characters.";
    case "auth/too-many-requests": return "Too many attempts. Wait a few minutes, or reset your password.";
    case "auth/popup-blocked": return "Your browser blocked the Google window. Allow pop-ups for this page and try again.";
    case "auth/operation-not-allowed": return "This way of signing in isn't turned on yet in Firebase.";
    case "auth/unauthorized-domain": return "This web address isn't approved for sign-in yet. Add it in Firebase, under Authentication, Settings, Authorized domains.";
    case "auth/network-request-failed": return "Can't connect. Check your internet and try again.";
    default: return "Sign-in didn't work. Try again.";
  }
}
