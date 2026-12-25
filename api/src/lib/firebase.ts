import { applicationDefault, cert, getApps, initializeApp, type App } from "firebase-admin/app";
import { getFirestore, type Firestore } from "firebase-admin/firestore";
import { env } from "./env";

function app(): App {
  const existing = getApps()[0];
  if (existing) return existing;
  const e = env();
  const options = { projectId: e.FIREBASE_PROJECT_ID, storageBucket: e.FIREBASE_STORAGE_BUCKET };
  // The emulators need no credentials.
  if (process.env.FIRESTORE_EMULATOR_HOST) return initializeApp(options);
  const credential =
    e.FIREBASE_CLIENT_EMAIL && e.FIREBASE_PRIVATE_KEY
      ? cert({ projectId: e.FIREBASE_PROJECT_ID, clientEmail: e.FIREBASE_CLIENT_EMAIL, privateKey: e.FIREBASE_PRIVATE_KEY.replace(/\\n/g, "\n") })
      : applicationDefault();
  return initializeApp({ ...options, credential });
}

let firestore: Firestore | undefined;
export function db(): Firestore {
  if (!firestore) {
    firestore = getFirestore(app());
    try {
      firestore.settings({ ignoreUndefinedProperties: true });
    } catch {
      // Already configured by a previous module instance during dev reloads.
    }
  }
  return firestore;
}
export const adminApp = app;
