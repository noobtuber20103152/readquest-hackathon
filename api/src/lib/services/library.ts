import { randomBytes } from "node:crypto";
import { Timestamp } from "firebase-admin/firestore";
import { FILE_TYPES, type FileType } from "../docs/extract";
import { env } from "../env";
import { ApiError, notFound } from "../errors";
import { db } from "../firebase";
import { spendDailyQuota } from "../http";
import { documentRef, documents, jobs, user } from "../paths";
import { files, storage } from "../storage";
import { deleteDocumentVectors } from "../vectors";
import { enqueue, resumeIfStalled } from "./jobs";

/** Vercel turns away requests larger than 4.5 MB. */
const MAX_RELAY_MB = 4;

/** `relay` sends the file through the API. Browsers need it, because the bucket only accepts them after extra setup. */
export async function createUpload(uid: string, input: { fileName: string; fileSize: number; language?: string }, relay = false) {
  const ext = input.fileName.toLowerCase().split(".").pop() ?? "";
  if (!(ext in FILE_TYPES)) throw new ApiError(415, "unsupported_format", "Choose a PDF, DOCX or TXT file.");
  const fileType = ext as FileType;
  const maxBytes = env().MAX_UPLOAD_MB * 1024 * 1024;
  if (input.fileSize > maxBytes) throw new ApiError(413, "too_large", `That file is larger than ${env().MAX_UPLOAD_MB} MB.`);
  if (relay && process.env.VERCEL && input.fileSize > MAX_RELAY_MB * 1024 * 1024) {
    throw new ApiError(413, "too_large", `In the browser, files can be up to ${MAX_RELAY_MB} MB. Use the Android app for larger books.`);
  }
  await spendDailyQuota(uid, "uploads", env().UPLOADS_PER_DAY);
  const id = `d${BigInt(`0x${randomBytes(12).toString("hex")}`).toString(36).padStart(19, "0")}`;
  const storagePath = files.original(uid, id, fileType);
  await documents(uid).doc(id).set({
    title: input.fileName.replace(/\.[^.]+$/, "").replace(/[_-]+/g, " ").trim().slice(0, 160) || "Untitled",
    originalFileName: input.fileName, fileType, storagePath, fileSize: input.fileSize, language: null, scanLanguage: input.language ?? null, totalPages: null, totalChapters: 0, completedChapters: 0, readyChapters: 0,
    processingStatus: "awaiting_upload", processingProgress: 0, processingError: null, createdAt: Timestamp.now(), updatedAt: Timestamp.now(), lastOpenedAt: Timestamp.now(),
  });
  const signed = relay ? null : await storage().uploadUrl(storagePath, FILE_TYPES[fileType], input.fileSize);
  return {
    documentId: id,
    upload: signed ? { ...signed, method: "PUT", needsAuth: false } : { url: `/api/documents/${id}/file`, method: "PUT", headers: { "Content-Type": FILE_TYPES[fileType] }, needsAuth: true },
  };
}

/** Receives a file from a browser, or when storage can't hand out signed URLs. */
export async function receiveFile(uid: string, id: string, data: Buffer) {
  const doc = await load(uid, id);
  if (doc.processingStatus !== "awaiting_upload") throw new ApiError(409, "already_uploaded", "This file has already been uploaded.");
  if (!data.length || data.length > env().MAX_UPLOAD_MB * 1024 * 1024) throw new ApiError(413, "too_large", `Files must be between 1 byte and ${env().MAX_UPLOAD_MB} MB.`);
  await storage().save(doc.storagePath, data, FILE_TYPES[doc.fileType as FileType]);
  return { ok: true };
}

export async function processDocument(uid: string, id: string) {
  const doc = await load(uid, id);
  if (doc.processingStatus === "completed") return view(id, doc);
  if (doc.processingStatus === "failed" && doc.processingError && !doc.processingError.retryable) throw new ApiError(422, doc.processingError.code, doc.processingError.message);
  if (["awaiting_upload", "failed"].includes(doc.processingStatus)) {
    const size = await storage().size(doc.storagePath);
    if (size === null) throw new ApiError(409, "file_missing", "The file hasn't finished uploading.");
    if (size > env().MAX_UPLOAD_MB * 1024 * 1024) throw new ApiError(413, "too_large", `That file is larger than ${env().MAX_UPLOAD_MB} MB.`);
    await documentRef(uid, id).update({ processingStatus: "queued", processingError: null, fileSize: size, updatedAt: Timestamp.now() });
  }
  await enqueue("document", uid, id);
  return view(id, await load(uid, id));
}

async function load(uid: string, id: string) {
  const snap = await documentRef(uid, id).get();
  if (!snap.exists) throw notFound("That document");
  return snap.data()!;
}
export const view = (id: string, d: FirebaseFirestore.DocumentData) => ({
  id, title: d.title as string, originalFileName: d.originalFileName, fileType: d.fileType, fileSize: d.fileSize, scanned: !!d.scanned, sample: !!d.sample, language: d.language, totalPages: d.totalPages,
  totalChapters: d.totalChapters as number, completedChapters: (d.completedChapters ?? 0) as number, readyChapters: d.readyChapters ?? 0,
  chaptersInProgress: (d.chaptersInProgress ?? []) as { chapterNumber: number; percent: number }[],
  completionPercentage: d.totalChapters ? Math.round(((d.completedChapters ?? 0) / d.totalChapters) * 100) : 0,
  currentChapterId: (d.currentChapterId ?? null) as string | null, processingStatus: d.processingStatus as string, processingProgress: d.processingProgress,
  processingError: d.processingError ? { code: d.processingError.code, message: d.processingError.message, retryable: d.processingError.retryable } : null,
  createdAt: d.createdAt, lastOpenedAt: d.lastOpenedAt,
});

export async function getDocument(uid: string, id: string) {
  const doc = await load(uid, id);
  if (!["completed", "failed", "awaiting_upload"].includes(doc.processingStatus)) await resumeIfStalled("document", uid, id);
  return view(id, doc);
}
export async function listDocuments(uid: string, limit: number, cursor?: string) {
  let query = documents(uid).orderBy("lastOpenedAt", "desc").limit(limit + 1);
  if (cursor) {
    const at = await documentRef(uid, cursor).get();
    if (at.exists) query = query.startAfter(at);
  }
  const docs = (await query.get()).docs;
  const page = docs.slice(0, limit);
  return {
    // An upload the app never finished is not a book yet.
    documents: page.map((d) => view(d.id, d.data())).filter((d) => d.processingStatus !== "awaiting_upload"),
    nextCursor: docs.length > limit ? page.at(-1)!.id : null,
  };
}

export async function deleteDocument(uid: string, id: string) {
  await load(uid, id);
  const ref = documentRef(uid, id);
  await jobs().doc(`document_${uid}_${id}`).delete();
  await deleteDocumentVectors(id).catch(() => {
    throw new ApiError(502, "vector_store_failed", "The document couldn't be fully deleted. Try again.");
  });
  await storage().deletePrefix(files.document(uid, id));
  const remove = async (refs: FirebaseFirestore.DocumentReference[]) => {
    for (let i = 0; i < refs.length; i += 400) {
      const batch = db().batch();
      refs.slice(i, i + 400).forEach((r) => batch.delete(r));
      await batch.commit();
    }
  };
  const owned = await Promise.all(
    ["chapterProgress", "gameQueues", "gameSessions", "audiobooks", "concepts", "readingSessions"].map((c) => user(uid).collection(c).where("documentId", "==", id).get()),
  );
  await remove(owned.flatMap((q) => q.docs.map((d) => d.ref)));
  const chapterDocs = (await ref.collection("chapters").get()).docs;
  for (const c of chapterDocs) await remove([...(await c.ref.collection("games").get()).docs.map((g) => g.ref), c.ref]);
  await ref.delete();
  return { ok: true };
}
