import { createLocalJWKSet, exportJWK, generateKeyPair, SignJWT, UnsecuredJWT, type JWTPayload } from "jose";
import { beforeAll, describe, expect, it } from "vitest";
import { verifyIdToken } from "@/lib/tokens";

const now = () => Math.floor(Date.now() / 1000);
const claims = (extra: JWTPayload = {}): JWTPayload => ({
  iss: "https://securetoken.google.com/reedquest", aud: "reedquest", sub: "asha", auth_time: now() - 5, iat: now() - 5, exp: now() + 3600, email: "asha@example.com", ...extra,
});
describe("Firebase ID tokens", () => {
  let keys: ReturnType<typeof createLocalJWKSet>;
  let sign: (c: JWTPayload) => Promise<string>;
  let forge: (c: JWTPayload) => Promise<string>;
  beforeAll(async () => {
    const [real, fake] = await Promise.all([generateKeyPair("RS256"), generateKeyPair("RS256")]);
    keys = createLocalJWKSet({ keys: [{ ...(await exportJWK(real.publicKey)), kid: "k1", alg: "RS256" }] });
    const signer = (key: typeof real.privateKey) => (c: JWTPayload) => new SignJWT(c).setProtectedHeader({ alg: "RS256", kid: "k1" }).sign(key);
    sign = signer(real.privateKey);
    forge = signer(fake.privateKey);
  });
  it("accepts a token signed by Google for this project", async () => {
    expect(await verifyIdToken(await sign(claims()), "reedquest", keys)).toEqual({ uid: "asha", email: "asha@example.com", name: undefined, picture: undefined });
  });
  it.each<[string, JWTPayload]>([
    ["another project", { aud: "other", iss: "https://securetoken.google.com/other" }], ["another issuer", { iss: "https://evil.example" }], ["an expired token", { exp: now() - 10 }],
    ["no user", { sub: "" }], ["a sign-in from the future", { auth_time: now() + 9999 }],
  ])("refuses %s", async (_, extra) => {
    await expect(verifyIdToken(await sign(claims(extra)), "reedquest", keys)).rejects.toMatchObject({ status: 401 });
  });
  it("refuses forged and unsigned tokens", async () => {
    await expect(verifyIdToken(await forge(claims()), "reedquest", keys)).rejects.toMatchObject({ status: 401 });
    await expect(verifyIdToken(new UnsecuredJWT(claims()).encode(), "reedquest", keys)).rejects.toMatchObject({ status: 401 });
    await expect(verifyIdToken("check", "reedquest", keys)).rejects.toMatchObject({ status: 401 });
  });
});
