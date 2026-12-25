import { createRemoteJWKSet, errors, jwtVerify, UnsecuredJWT, type JWTPayload, type JWTVerifyGetKey } from "jose";
import { ApiError } from "./errors";

/**
 * Checks Firebase ID tokens against Google's published keys, following
 * https://firebase.google.com/docs/auth/admin/verify-id-tokens#verify_id_tokens_using_a_third-party_jwt_library
 * firebase-admin/auth does the same, but it cannot be loaded on Vercel.
 */
const GOOGLE_KEYS = new URL("https://www.googleapis.com/service_accounts/v1/jwk/securetoken@system.gserviceaccount.com");
let googleKeys: JWTVerifyGetKey | undefined;

export interface TokenClaims {
  uid: string;
  name?: string;
  email?: string;
  picture?: string;
}
const expired = () => new ApiError(401, "unauthenticated", "Your session has expired. Sign in again.");

export async function verifyIdToken(token: string, projectId: string, keys?: JWTVerifyGetKey): Promise<TokenClaims> {
  const expected = { issuer: `https://securetoken.google.com/${projectId}`, audience: projectId };
  let claims: JWTPayload;
  try {
    // The Auth emulator issues unsigned tokens. They are never accepted by a production build.
    if (!keys && process.env.FIREBASE_AUTH_EMULATOR_HOST && process.env.NODE_ENV !== "production") claims = UnsecuredJWT.decode(token, expected).payload;
    else claims = (await jwtVerify(token, keys ?? (googleKeys ??= createRemoteJWKSet(GOOGLE_KEYS)), { ...expected, algorithms: ["RS256"], requiredClaims: ["exp", "iat", "sub", "auth_time"] })).payload;
  } catch (e) {
    // Problems with the token are the caller's; failing to fetch Google's keys is ours.
    const unreachable = !(e instanceof errors.JOSEError) || e instanceof errors.JWKSTimeout || e.code === "ERR_JOSE_GENERIC";
    if (!unreachable) throw expired();
    console.error("Could not fetch Google's sign-in keys:", e instanceof Error ? e.name : "unknown");
    throw new ApiError(503, "unavailable", "Sign-in can't be checked right now. Try again in a minute.");
  }
  const now = Date.now() / 1000;
  if (!claims.sub || claims.sub.length > 128 || Number(claims.auth_time) > now + 60 || Number(claims.iat) > now + 60) throw expired();
  const text = (v: unknown) => (typeof v === "string" && v ? v : undefined);
  return { uid: claims.sub, name: text(claims.name), email: text(claims.email), picture: text(claims.picture) };
}
