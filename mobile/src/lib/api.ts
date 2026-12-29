import Constants from "expo-constants";
import { File, UploadType } from "expo-file-system";
import { Platform } from "react-native";
import { auth } from "./firebase";

/** In development the API runs on the same computer as Expo, so its address can be worked out. */
function baseUrl(): string {
  // The finished web app is served by the API itself.
  if (Platform.OS === "web" && !__DEV__) return window.location.origin;
  const set = process.env.EXPO_PUBLIC_API_URL;
  if (set) return set.replace(/\/$/, "");
  const host = Constants.expoConfig?.hostUri?.split(":")[0];
  return `http://${host ?? "localhost"}:3000`;
}
export const API_URL = baseUrl();

export class ApiFailure extends Error {
  constructor(public code: string, message: string, public status = 0) {
    super(message);
  }
}
export const messageOf = (e: unknown) => (e instanceof ApiFailure ? e.message : "Something went wrong. Try again.");

export async function authHeader(): Promise<Record<string, string>> {
  const token = await auth?.currentUser?.getIdToken();
  return token ? { Authorization: `Bearer ${token}` } : {};
}

export async function api<T>(method: "GET" | "POST" | "PUT" | "PATCH" | "DELETE", path: string, body?: unknown): Promise<T> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 30_000);
  let res: Response;
  try {
    res = await fetch(`${API_URL}/api${path}`, {
      method,
      headers: { ...(await authHeader()), "Content-Type": "application/json", "x-timezone": Intl.DateTimeFormat().resolvedOptions().timeZone ?? "UTC" },
      body: body === undefined ? undefined : JSON.stringify(body),
      signal: controller.signal,
    });
  } catch {
    throw new ApiFailure("offline", "Can't reach ReadQuest. Check your connection and try again.");
  } finally {
    clearTimeout(timer);
  }
  const json = (await res.json().catch(() => null)) as { error?: { code: string; message: string } } | null;
  if (!res.ok) throw new ApiFailure(json?.error?.code ?? "internal", json?.error?.message ?? "Something went wrong. Try again.", res.status);
  return json as T;
}

/** Sends a picked file, starts processing and returns the new document's id. */
export async function uploadDocument(file: { uri: string; name: string; size: number; language?: string }): Promise<string> {
  const { documentId, upload } = await api<{ documentId: string; upload: { url: string; headers: Record<string, string>; needsAuth: boolean } }>(
    "POST", "/documents/upload", { fileName: file.name, fileSize: file.size, language: file.language },
  );
  const url = upload.needsAuth ? API_URL + upload.url : upload.url;
  const headers = { ...upload.headers, ...(upload.needsAuth && (await authHeader())) };
  let status: number;
  try {
    status = Platform.OS === "web"
      ? (await fetch(url, { method: "PUT", headers, body: await (await fetch(file.uri)).blob() })).status
      : (await new File(file.uri).upload(url, { httpMethod: "PUT", uploadType: UploadType.BINARY_CONTENT, headers })).status;
  } catch {
    throw new ApiFailure("offline", "The upload was interrupted. Check your connection and try again.");
  }
  if (status >= 300) throw new ApiFailure("upload_failed", "The file couldn't be uploaded. Try again.", status);
  await api("POST", "/documents/process", { documentId });
  return documentId;
}
