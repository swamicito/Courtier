import fs from "node:fs/promises";
import path from "node:path";
import crypto from "node:crypto";
import { createReadStream } from "node:fs";
import type { Readable } from "node:stream";
import { GetObjectCommand, HeadObjectCommand, PutObjectCommand, S3Client } from "@aws-sdk/client-s3";
import { getSignedUrl } from "@aws-sdk/s3-request-presigner";
import { many, one, query } from "@/lib/db";

export const MAX_PROXY_UPLOAD_BYTES = 8 * 1024 * 1024;
export const MAX_IMAGE_UPLOAD_BYTES = 8 * 1024 * 1024;
export const MAX_DOCUMENT_UPLOAD_BYTES = 8 * 1024 * 1024;
export const MAX_VIDEO_UPLOAD_BYTES = 200 * 1024 * 1024;
export const VIDEO_CONTENT_TYPES = new Set(["video/mp4", "video/quicktime", "video/webm"]);

export type AssetKind = "image" | "video" | "document" | "file";

export type AssetRow = {
  id: string;
  club_id: string;
  filename: string;
  content_type: string;
  byte_size: number;
  storage_key: string;
  purpose: string;
  visibility: "private" | "public";
  kind: AssetKind;
  width: number | null;
  height: number | null;
  duration_seconds: number | string | null;
  poster_asset_id: string | null;
  created_by: string | null;
  created_at: Date | string;
};

type ObjectInfo = {
  contentType: string;
  size: number;
};

export type ObjectStreamResult = ObjectInfo & {
  stream: Readable;
  contentRange?: string;
};

type LocalUploadTokenPayload = {
  storageKey: string;
  contentType: string;
  byteSize: number;
  expiresAt: number;
};

let s3: S3Client | undefined;

function s3Client() {
  if (!s3) {
    s3 = new S3Client({
      region: process.env.S3_REGION || "us-east-1",
      endpoint: process.env.S3_ENDPOINT || undefined,
      forcePathStyle: !!process.env.S3_ENDPOINT,
      credentials: process.env.S3_ACCESS_KEY_ID
        ? {
            accessKeyId: process.env.S3_ACCESS_KEY_ID!,
            secretAccessKey: process.env.S3_SECRET_ACCESS_KEY!
          }
        : undefined
    });
  }
  return s3;
}

export function objectStorageProvider() {
  return (process.env.OBJECT_STORAGE || "local") === "s3" ? "s3" : "local";
}

function requireS3Bucket() {
  const bucket = process.env.S3_BUCKET;
  if (!bucket) throw new Error("S3_BUCKET must be configured when OBJECT_STORAGE=s3");
  return bucket;
}

function objectKeyPrefix() {
  const raw = (process.env.S3_KEY_PREFIX || "").trim().replace(/^\/+|\/+$/g, "");
  if (!raw) return "";
  if (raw.length > 160 || raw.includes("..") || raw.includes("\\") || !/^[a-zA-Z0-9][a-zA-Z0-9._/-]*$/.test(raw)) {
    throw new Error("Invalid S3_KEY_PREFIX");
  }
  return `${raw}/`;
}

function physicalStorageKey(storageKey: string) {
  return `${objectKeyPrefix()}${storageKey}`;
}

function localRoot() {
  return path.join(/*turbopackIgnore: true*/ process.cwd(), process.env.LOCAL_OBJECT_DIR || ".data/objects");
}

function assertSafeStorageKey(storageKey: string) {
  if (
    storageKey.length > 500 ||
    storageKey.startsWith("/") ||
    storageKey.includes("\\") ||
    storageKey.includes("..") ||
    !/^[a-zA-Z0-9][a-zA-Z0-9._/-]*$/.test(storageKey)
  ) {
    throw new Error("Invalid storage key");
  }
}

function localPathForKey(storageKey: string) {
  assertSafeStorageKey(storageKey);
  const root = path.resolve(localRoot());
  const fullPath = path.resolve(root, storageKey);
  if (!fullPath.startsWith(`${root}${path.sep}`)) throw new Error("Invalid storage key");
  return fullPath;
}

export function assetKindForContentType(contentType: string): AssetKind {
  const normalized = contentType.toLowerCase();
  if (normalized.startsWith("image/")) return "image";
  if (normalized.startsWith("video/")) return "video";
  if (normalized === "application/pdf") return "document";
  return "file";
}

export function validateAssetUpload(input: { contentType: string; byteSize: number }) {
  const contentType = input.contentType.toLowerCase();
  const allowed = new Set(["image/jpeg", "image/png", "image/webp", "image/gif", "application/pdf", ...VIDEO_CONTENT_TYPES]);
  if (!allowed.has(contentType)) {
    throw new Error("Only JPEG, PNG, WebP, GIF, PDF, MP4, QuickTime, and WebM files are allowed");
  }
  if (!Number.isSafeInteger(input.byteSize) || input.byteSize <= 0) throw new Error("File is empty or has an invalid size");
  const kind = assetKindForContentType(contentType);
  const maxBytes = kind === "video" ? MAX_VIDEO_UPLOAD_BYTES : kind === "image" ? MAX_IMAGE_UPLOAD_BYTES : MAX_DOCUMENT_UPLOAD_BYTES;
  if (input.byteSize > maxBytes) {
    throw new Error(kind === "video" ? "Videos must be 200 MB or smaller" : "Images and PDFs must be 8 MB or smaller");
  }
  return { kind, maxBytes, contentType };
}

function validatePurpose(purpose: string) {
  const normalized = purpose.trim().toLowerCase();
  if (!/^[a-z0-9][a-z0-9_-]{0,39}$/.test(normalized)) throw new Error("Invalid asset purpose");
  return normalized;
}

function optionalDimension(value: number | null | undefined, label: string) {
  if (value == null) return null;
  if (!Number.isSafeInteger(value) || value <= 0 || value > 20000) throw new Error(`Invalid ${label}`);
  return value;
}

function optionalDuration(value: number | null | undefined) {
  if (value == null) return null;
  if (!Number.isFinite(value) || value <= 0 || value > 14_400) throw new Error("Invalid video duration");
  return Math.round(value * 100) / 100;
}

export function sanitizeFilename(filename: string) {
  return filename.replace(/[^a-zA-Z0-9._-]+/g, "-").slice(-120) || "upload";
}

export function createStorageKey(clubId: string, filename: string) {
  const safeName = sanitizeFilename(filename);
  return `${clubId}/${crypto.randomUUID()}-${safeName}`;
}

function assertClubStorageKey(clubId: string, storageKey: string) {
  assertSafeStorageKey(storageKey);
  const prefix = `${clubId}/`;
  if (!storageKey.startsWith(prefix)) throw new Error("Upload does not belong to this club");
  const objectName = storageKey.slice(prefix.length);
  if (!/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}-[^/]+$/i.test(objectName)) {
    throw new Error("Invalid upload key");
  }
}

export async function putObject(storageKey: string, bytes: Buffer, contentType: string) {
  assertSafeStorageKey(storageKey);
  if (objectStorageProvider() === "s3") {
    await s3Client().send(
      new PutObjectCommand({
        Bucket: requireS3Bucket(),
        Key: physicalStorageKey(storageKey),
        Body: bytes,
        ContentType: contentType,
        CacheControl: "private, max-age=0, must-revalidate"
      })
    );
    return;
  }
  const fullPath = localPathForKey(storageKey);
  await fs.mkdir(path.dirname(fullPath), { recursive: true });
  await fs.writeFile(fullPath, bytes);
}

function isMissingObjectError(error: unknown) {
  const typed = error as { name?: string; code?: string; $metadata?: { httpStatusCode?: number } };
  return typed.name === "NoSuchKey" || typed.name === "NotFound" || typed.code === "ENOENT" || typed.$metadata?.httpStatusCode === 404;
}

export async function statObject(storageKey: string, fallbackContentType: string): Promise<ObjectInfo | null> {
  assertSafeStorageKey(storageKey);
  if (objectStorageProvider() === "s3") {
    try {
      const result = await s3Client().send(new HeadObjectCommand({ Bucket: requireS3Bucket(), Key: physicalStorageKey(storageKey) }));
      return { contentType: result.ContentType || fallbackContentType, size: Number(result.ContentLength || 0) };
    } catch (error) {
      if (isMissingObjectError(error)) return null;
      throw error;
    }
  }
  try {
    const stat = await fs.stat(localPathForKey(storageKey));
    if (!stat.isFile()) return null;
    return { contentType: fallbackContentType, size: stat.size };
  } catch (error) {
    if (isMissingObjectError(error)) return null;
    throw error;
  }
}

export async function getObjectStream(
  storageKey: string,
  fallbackContentType: string,
  range?: { start: number; end: number }
): Promise<ObjectStreamResult | null> {
  assertSafeStorageKey(storageKey);
  if (objectStorageProvider() === "s3") {
    try {
      const result = await s3Client().send(
        new GetObjectCommand({
          Bucket: requireS3Bucket(),
          Key: physicalStorageKey(storageKey),
          Range: range ? `bytes=${range.start}-${range.end}` : undefined
        })
      );
      if (!result.Body) return null;
      return {
        stream: result.Body as Readable,
        contentType: result.ContentType || fallbackContentType,
        size: Number(result.ContentLength || 0),
        contentRange: result.ContentRange
      };
    } catch (error) {
      if (isMissingObjectError(error)) return null;
      throw error;
    }
  }
  const fullPath = localPathForKey(storageKey);
  try {
    const stat = await fs.stat(fullPath);
    if (!stat.isFile() || stat.size === 0) return null;
    const start = range?.start ?? 0;
    const end = Math.min(range?.end ?? stat.size - 1, stat.size - 1);
    if (start >= stat.size || end < start) return null;
    return {
      stream: createReadStream(fullPath, { start, end }),
      contentType: fallbackContentType,
      size: end - start + 1,
      contentRange: range ? `bytes ${start}-${end}/${stat.size}` : undefined
    };
  } catch (error) {
    if (isMissingObjectError(error)) return null;
    throw error;
  }
}

function uploadSigningSecret() {
  return process.env.UPLOAD_SIGNING_SECRET || process.env.AUTH_SECRET || process.env.DATABASE_URL || "development-upload-secret";
}

function signEncodedPayload(encodedPayload: string) {
  return crypto.createHmac("sha256", uploadSigningSecret()).update(encodedPayload).digest("base64url");
}

function createLocalUploadToken(payload: LocalUploadTokenPayload) {
  const encodedPayload = Buffer.from(JSON.stringify(payload), "utf8").toString("base64url");
  return `${encodedPayload}.${signEncodedPayload(encodedPayload)}`;
}

export function verifyLocalUploadToken(token: string): LocalUploadTokenPayload | null {
  const [encodedPayload, signature] = token.split(".");
  if (!encodedPayload || !signature) return null;
  const expected = signEncodedPayload(encodedPayload);
  const providedBuffer = Buffer.from(signature);
  const expectedBuffer = Buffer.from(expected);
  if (providedBuffer.length !== expectedBuffer.length || !crypto.timingSafeEqual(providedBuffer, expectedBuffer)) return null;
  try {
    const payload = JSON.parse(Buffer.from(encodedPayload, "base64url").toString("utf8")) as LocalUploadTokenPayload;
    if (!payload.storageKey || !payload.contentType || !Number.isSafeInteger(payload.byteSize) || payload.expiresAt < Date.now()) return null;
    assertSafeStorageKey(payload.storageKey);
    return payload;
  } catch {
    return null;
  }
}

export async function createUploadTarget(input: { clubId: string; filename: string; contentType: string; byteSize: number }) {
  const validated = validateAssetUpload(input);
  const storageKey = createStorageKey(input.clubId, input.filename);
  const expiresAt = new Date(Date.now() + 15 * 60 * 1000);
  if (objectStorageProvider() === "s3") {
    const command = new PutObjectCommand({
      Bucket: requireS3Bucket(),
      Key: physicalStorageKey(storageKey),
      ContentType: validated.contentType
    });
    const uploadUrl = await getSignedUrl(s3Client(), command, { expiresIn: 15 * 60 });
    return {
      mode: "s3" as const,
      storageKey,
      uploadUrl,
      method: "PUT" as const,
      headers: { "content-type": validated.contentType },
      expiresAt: expiresAt.toISOString()
    };
  }
  const token = createLocalUploadToken({
    storageKey,
    contentType: validated.contentType,
    byteSize: input.byteSize,
    expiresAt: expiresAt.getTime()
  });
  return {
    mode: "local" as const,
    storageKey,
    uploadUrl: `/api/uploads/local/${token}`,
    method: "PUT" as const,
    headers: { "content-type": validated.contentType },
    expiresAt: expiresAt.toISOString()
  };
}

async function insertAssetRecord(input: {
  clubId: string;
  filename: string;
  contentType: string;
  byteSize: number;
  storageKey: string;
  purpose: string;
  createdBy: string;
  kind: AssetKind;
  width?: number | null;
  height?: number | null;
  durationSeconds?: number | null;
  posterAssetId?: string | null;
}) {
  const result = await query<AssetRow>(
    `INSERT INTO assets(
       club_id, filename, content_type, byte_size, storage_key, purpose, visibility, kind,
       width, height, duration_seconds, poster_asset_id, created_by
     ) VALUES ($1,$2,$3,$4,$5,$6,'private',$7,$8,$9,$10,$11,$12) RETURNING *`,
    [
      input.clubId,
      input.filename,
      input.contentType,
      input.byteSize,
      input.storageKey,
      validatePurpose(input.purpose),
      input.kind,
      optionalDimension(input.width, "width"),
      optionalDimension(input.height, "height"),
      optionalDuration(input.durationSeconds),
      input.posterAssetId || null,
      input.createdBy
    ]
  );
  return result.rows[0];
}

export async function saveAsset(input: {
  clubId: string;
  file: File;
  purpose: string;
  createdBy: string;
  width?: number | null;
  height?: number | null;
  durationSeconds?: number | null;
  posterAssetId?: string | null;
}) {
  const bytes = Buffer.from(await input.file.arrayBuffer());
  if (bytes.byteLength === 0) throw new Error("File is empty");
  if (bytes.byteLength > MAX_PROXY_UPLOAD_BYTES) {
    throw new Error("Files uploaded through this form must be 8 MB or smaller; use the direct upload control for videos");
  }
  const validated = validateAssetUpload({ contentType: input.file.type, byteSize: bytes.byteLength });
  const storageKey = createStorageKey(input.clubId, input.file.name);
  await putObject(storageKey, bytes, validated.contentType);
  return insertAssetRecord({
    clubId: input.clubId,
    filename: input.file.name,
    contentType: validated.contentType,
    byteSize: bytes.byteLength,
    storageKey,
    purpose: input.purpose,
    createdBy: input.createdBy,
    kind: validated.kind,
    width: input.width,
    height: input.height,
    durationSeconds: input.durationSeconds,
    posterAssetId: input.posterAssetId
  });
}

export async function confirmUploadedAsset(input: {
  clubId: string;
  storageKey: string;
  filename: string;
  contentType: string;
  byteSize: number;
  purpose: string;
  createdBy: string;
  width?: number | null;
  height?: number | null;
  durationSeconds?: number | null;
  posterAssetId?: string | null;
}) {
  const validated = validateAssetUpload(input);
  assertClubStorageKey(input.clubId, input.storageKey);
  const objectInfo = await statObject(input.storageKey, validated.contentType);
  if (!objectInfo) throw new Error("Uploaded object was not found; upload the file before confirming it");
  if (objectInfo.size !== input.byteSize) throw new Error("Uploaded file size did not match the confirmed upload");
  const objectContentType = objectInfo.contentType.split(";")[0].trim().toLowerCase();
  if (objectContentType !== validated.contentType) throw new Error("Uploaded file content type did not match the confirmed upload");
  if (input.posterAssetId) {
    const poster = await getAsset(input.posterAssetId);
    if (!poster || poster.club_id !== input.clubId || poster.kind !== "image") throw new Error("Video poster must be an image belonging to this club");
  }
  return insertAssetRecord({
    ...input,
    contentType: validated.contentType,
    kind: validated.kind
  });
}

export async function getAsset(id: string) {
  return one<AssetRow>("SELECT * FROM assets WHERE id = $1", [id]);
}

export async function getAssetsByIds(clubId: string, ids: string[]) {
  if (ids.length === 0) return [];
  return many<AssetRow>("SELECT * FROM assets WHERE club_id = $1 AND id = ANY($2::uuid[])", [clubId, ids]);
}

export async function listAssetsForClub(clubId: string, limit = 50) {
  return many<AssetRow>("SELECT * FROM assets WHERE club_id = $1 ORDER BY created_at DESC LIMIT $2", [clubId, Math.max(1, Math.min(200, limit))]);
}

export async function markAssetPublic(assetId: string, clubId: string) {
  await query("UPDATE assets SET visibility = 'public' WHERE id = $1 AND club_id = $2", [assetId, clubId]);
}

export function collectUuids(value: unknown, output = new Set<string>()) {
  if (typeof value === "string" && /^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(value)) {
    output.add(value);
  } else if (Array.isArray(value)) {
    for (const item of value) collectUuids(item, output);
  } else if (value && typeof value === "object") {
    for (const item of Object.values(value)) collectUuids(item, output);
  }
  return output;
}
