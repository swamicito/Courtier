import fs from "node:fs/promises";
import path from "node:path";
import crypto from "node:crypto";
import { GetObjectCommand, PutObjectCommand, S3Client } from "@aws-sdk/client-s3";
import { one, query } from "@/lib/db";

type StoredObject = {
  bytes: Buffer;
  contentType: string;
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

function localRoot() {
  return path.join(/*turbopackIgnore: true*/ process.cwd(), process.env.LOCAL_OBJECT_DIR || ".data/objects");
}

export async function putObject(storageKey: string, bytes: Buffer, contentType: string) {
  if ((process.env.OBJECT_STORAGE || "local") === "s3") {
    await s3Client().send(
      new PutObjectCommand({
        Bucket: process.env.S3_BUCKET,
        Key: storageKey,
        Body: bytes,
        ContentType: contentType,
        CacheControl: "private, max-age=0, must-revalidate"
      })
    );
    return;
  }
  const fullPath = path.join(/*turbopackIgnore: true*/ localRoot(), storageKey);
  await fs.mkdir(path.dirname(fullPath), { recursive: true });
  await fs.writeFile(fullPath, bytes);
}

export async function getObject(storageKey: string, fallbackContentType: string): Promise<StoredObject | null> {
  if ((process.env.OBJECT_STORAGE || "local") === "s3") {
    try {
      const result = await s3Client().send(new GetObjectCommand({ Bucket: process.env.S3_BUCKET, Key: storageKey }));
      const bytes = Buffer.from(await result.Body!.transformToByteArray());
      return { bytes, contentType: result.ContentType || fallbackContentType };
    } catch (error) {
      if ((error as { name?: string }).name === "NoSuchKey") return null;
      throw error;
    }
  }
  try {
    const bytes = await fs.readFile(path.join(/*turbopackIgnore: true*/ localRoot(), storageKey));
    return { bytes, contentType: fallbackContentType };
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code === "ENOENT") return null;
    throw error;
  }
}

export type AssetRow = {
  id: string;
  club_id: string;
  filename: string;
  content_type: string;
  byte_size: number;
  storage_key: string;
  purpose: string;
  visibility: "private" | "public";
  created_by: string | null;
};

export async function saveAsset(input: {
  clubId: string;
  file: File;
  purpose: string;
  createdBy: string;
}) {
  const allowed = new Set(["image/jpeg", "image/png", "image/webp", "image/gif", "application/pdf"]);
  if (!allowed.has(input.file.type)) throw new Error("Only JPEG, PNG, WebP, GIF, and PDF files are allowed");
  const bytes = Buffer.from(await input.file.arrayBuffer());
  if (bytes.byteLength === 0) throw new Error("File is empty");
  if (bytes.byteLength > 8 * 1024 * 1024) throw new Error("Files must be 8 MB or smaller");
  const safeName = input.file.name.replace(/[^a-zA-Z0-9._-]+/g, "-").slice(-120) || "upload";
  const storageKey = `${input.clubId}/${crypto.randomUUID()}-${safeName}`;
  await putObject(storageKey, bytes, input.file.type);
  const result = await query<AssetRow>(
    `INSERT INTO assets(club_id, filename, content_type, byte_size, storage_key, purpose, visibility, created_by)
     VALUES ($1,$2,$3,$4,$5,$6,'private',$7) RETURNING *`,
    [input.clubId, input.file.name, input.file.type, bytes.byteLength, storageKey, input.purpose, input.createdBy]
  );
  return result.rows[0];
}

export async function getAsset(id: string) {
  return one<AssetRow>("SELECT * FROM assets WHERE id = $1", [id]);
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
