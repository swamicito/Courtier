import crypto from "node:crypto";

function tokenEncryptionKey() {
  const secret = process.env.ORDER_TOKEN_ENCRYPTION_KEY || process.env.AUTH_SECRET || process.env.DATABASE_URL || "development-order-token-secret";
  return crypto.createHash("sha256").update(secret).digest();
}

export function encryptPickupToken(token: string) {
  const iv = crypto.randomBytes(12);
  const cipher = crypto.createCipheriv("aes-256-gcm", tokenEncryptionKey(), iv);
  const encrypted = Buffer.concat([cipher.update(token, "utf8"), cipher.final()]);
  const tag = cipher.getAuthTag();
  return ["v1", iv.toString("base64url"), tag.toString("base64url"), encrypted.toString("base64url")].join(".");
}

export function decryptPickupToken(ciphertext: string | null | undefined) {
  if (!ciphertext) return null;
  try {
    const [version, ivValue, tagValue, encryptedValue] = ciphertext.split(".");
    if (version !== "v1" || !ivValue || !tagValue || !encryptedValue) return null;
    const decipher = crypto.createDecipheriv("aes-256-gcm", tokenEncryptionKey(), Buffer.from(ivValue, "base64url"));
    decipher.setAuthTag(Buffer.from(tagValue, "base64url"));
    return Buffer.concat([decipher.update(Buffer.from(encryptedValue, "base64url")), decipher.final()]).toString("utf8");
  } catch {
    return null;
  }
}
