import { mkdir, readFile, rm, stat, writeFile } from "node:fs/promises";
import path from "node:path";
import {
  DeleteObjectCommand, GetObjectCommand, HeadObjectCommand, ListObjectsV2Command, ListObjectVersionsCommand, PutObjectCommand, S3Client, S3ServiceException, type ObjectIdentifier,
} from "@aws-sdk/client-s3";
import { getSignedUrl } from "@aws-sdk/s3-request-presigner";
import { getStorage } from "firebase-admin/storage";
import { adminApp } from "./firebase";
import { env, requireSetting } from "./env";

export interface FileStore {
  save(file: string, data: Buffer | string, contentType: string): Promise<void>;
  read(file: string): Promise<Buffer>;
  size(file: string): Promise<number | null>;
  deletePrefix(prefix: string): Promise<void>;
  /** A short-lived URL the app can PUT to directly, or null when the API must relay the bytes. */
  uploadUrl(file: string, contentType: string, size: number): Promise<{ url: string; headers: Record<string, string> } | null>;
  /** A short-lived URL for reading, or null when the API must relay the bytes. */
  readUrl(file: string): Promise<string | null>;
}

class FirebaseFileStore implements FileStore {
  private bucket = getStorage(adminApp()).bucket(requireSetting("FIREBASE_STORAGE_BUCKET"));
  private canSign = !process.env.FIREBASE_STORAGE_EMULATOR_HOST;
  async save(file: string, data: Buffer | string, contentType: string) {
    await this.bucket.file(file).save(data, { contentType, resumable: false });
  }
  async read(file: string) {
    return (await this.bucket.file(file).download())[0];
  }
  async size(file: string) {
    const f = this.bucket.file(file);
    if (!(await f.exists())[0]) return null;
    return Number((await f.getMetadata())[0].size ?? 0);
  }
  async deletePrefix(prefix: string) {
    await this.bucket.deleteFiles({ prefix, force: true });
  }
  async uploadUrl(file: string, contentType: string, size: number) {
    if (!this.canSign) return null;
    // Storage itself refuses anything larger than the size that was checked.
    const headers = { "x-goog-content-length-range": `1,${size}` };
    const [url] = await this.bucket.file(file).getSignedUrl({
      version: "v4",
      action: "write",
      expires: Date.now() + 15 * 60_000,
      contentType,
      extensionHeaders: headers,
    });
    return { url, headers: { ...headers, "Content-Type": contentType } };
  }
  async readUrl(file: string) {
    if (!this.canSign) return null;
    return (await this.bucket.file(file).getSignedUrl({ version: "v4", action: "read", expires: Date.now() + 6 * 3600_000 }))[0];
  }
}

/** Backblaze B2, Cloudflare R2, Amazon S3 and anything else that speaks the S3 protocol. The bucket stays private. */
class S3FileStore implements FileStore {
  private bucket = requireSetting("S3_BUCKET");
  private client: S3Client;
  constructor() {
    const given = requireSetting("S3_ENDPOINT").replace(/\/+$/, "");
    const endpoint = /^https?:\/\//.test(given) ? given : `https://${given}`;
    // Backblaze puts the region in the address (s3.us-east-005.backblazeb2.com); R2 uses "auto".
    const region = env().S3_REGION ?? /\bs3\.([a-z0-9-]+)\./.exec(endpoint)?.[1] ?? "auto";
    this.client = new S3Client({
      endpoint,
      region,
      forcePathStyle: true,
      credentials: { accessKeyId: requireSetting("S3_ACCESS_KEY_ID"), secretAccessKey: requireSetting("S3_SECRET_ACCESS_KEY") },
      // Not every S3-compatible service understands the SDK's newer automatic checksums.
      requestChecksumCalculation: "WHEN_REQUIRED",
      responseChecksumValidation: "WHEN_REQUIRED",
    });
  }
  private at(file: string) {
    return { Bucket: this.bucket, Key: file };
  }
  async save(file: string, data: Buffer | string, contentType: string) {
    await this.client.send(new PutObjectCommand({ ...this.at(file), Body: data, ContentType: contentType }));
  }
  async read(file: string) {
    const res = await this.client.send(new GetObjectCommand(this.at(file)));
    return Buffer.from(await res.Body!.transformToByteArray());
  }
  async size(file: string) {
    try {
      return (await this.client.send(new HeadObjectCommand(this.at(file)))).ContentLength ?? 0;
    } catch (e) {
      if (e instanceof S3ServiceException && e.$metadata.httpStatusCode === 404) return null;
      throw e;
    }
  }
  async deletePrefix(prefix: string) {
    for (let found = await this.list(prefix); found.length; found = await this.list(prefix)) {
      for (let i = 0; i < found.length; i += 10) {
        await Promise.all(found.slice(i, i + 10).map((o) => this.client.send(new DeleteObjectCommand({ Bucket: this.bucket, ...o }))));
      }
    }
  }
  /** Backblaze keeps old versions, and a plain delete only hides a file, so each version is removed by its ID. */
  private async list(prefix: string): Promise<(ObjectIdentifier & { Key: string })[]> {
    const where = { Bucket: this.bucket, Prefix: prefix };
    try {
      const res = await this.client.send(new ListObjectVersionsCommand(where));
      return [...(res.Versions ?? []), ...(res.DeleteMarkers ?? [])].map((v) => ({ Key: v.Key!, VersionId: v.VersionId }));
    } catch (e) {
      // R2 has no versions and does not offer that call.
      if (!(e instanceof S3ServiceException && [405, 501].includes(e.$metadata.httpStatusCode ?? 0))) throw e;
      return ((await this.client.send(new ListObjectsV2Command(where))).Contents ?? []).map((o) => ({ Key: o.Key! }));
    }
  }
  async uploadUrl(file: string, contentType: string, size: number) {
    // The exact length is part of the signature, so a larger file is refused.
    const url = await getSignedUrl(this.client, new PutObjectCommand({ ...this.at(file), ContentType: contentType, ContentLength: size }), {
      expiresIn: 15 * 60, signableHeaders: new Set(["content-type", "content-length", "host"]),
    });
    return { url, headers: { "Content-Type": contentType } };
  }
  readUrl(file: string) {
    return getSignedUrl(this.client, new GetObjectCommand(this.at(file)), { expiresIn: 6 * 3600 });
  }
}

/** Local development only: lets the API run before Firebase Storage billing is set up. */
class DiskFileStore implements FileStore {
  private root = path.join(process.cwd(), ".data", "storage");
  private at(file: string) {
    const full = path.resolve(/*turbopackIgnore: true*/ this.root, file);
    if (!full.startsWith(this.root + path.sep)) throw new Error("Path outside storage root");
    return full;
  }
  async save(file: string, data: Buffer | string) {
    await mkdir(path.dirname(this.at(file)), { recursive: true });
    await writeFile(this.at(file), data);
  }
  read(file: string) {
    return readFile(this.at(file));
  }
  async size(file: string) {
    return stat(this.at(file)).then((s) => s.size, () => null);
  }
  async deletePrefix(prefix: string) {
    await rm(this.at(prefix), { recursive: true, force: true });
  }
  async uploadUrl() {
    return null;
  }
  async readUrl() {
    return null;
  }
}

let store: FileStore | undefined;
const drivers = { firebase: FirebaseFileStore, s3: S3FileStore, disk: DiskFileStore };
export const storage = (): FileStore => (store ??= new drivers[env().STORAGE_DRIVER]());

export const files = {
  document: (uid: string, documentId: string) => `users/${uid}/documents/${documentId}/`,
  original: (uid: string, documentId: string, ext: string) => `users/${uid}/documents/${documentId}/original.${ext}`,
  extracted: (uid: string, documentId: string) => `users/${uid}/documents/${documentId}/extracted.json`,
  chapter: (uid: string, documentId: string, chapterId: string) => `users/${uid}/documents/${documentId}/chapters/${chapterId}.json`,
  knowledge: (uid: string, documentId: string, chapterId: string) => `users/${uid}/documents/${documentId}/knowledge/${chapterId}.json`,
  audio: (uid: string, documentId: string, chapterId: string, n: number) =>
    `users/${uid}/documents/${documentId}/audio/${chapterId}/${String(n).padStart(4, "0")}.mp3`,
  /** A chapter translated for one audiobook, as a list of pieces. */
  translation: (uid: string, documentId: string, audiobookId: string) => `users/${uid}/documents/${documentId}/translations/${audiobookId}.json`,
  line: (uid: string, documentId: string, hash: string) => `users/${uid}/documents/${documentId}/lines/${hash}.mp3`,
};
export const saveJson = (file: string, value: unknown) => storage().save(file, JSON.stringify(value), "application/json");
export const readJson = async <T>(file: string): Promise<T> => JSON.parse((await storage().read(file)).toString("utf8")) as T;
