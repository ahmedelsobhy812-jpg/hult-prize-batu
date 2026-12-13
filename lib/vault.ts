import "server-only";
import { createCipheriv, createDecipheriv, randomBytes } from "node:crypto";

/**
 * Credential vault: AES-256-GCM (authenticated encryption).
 * The key exists only in the server environment (CREDENTIAL_VAULT_KEY, 32 random bytes as base64);
 * the database stores nothing but the ciphertext.
 */
const AAD = Buffer.from("hult-prize-batu:credentials:v1");

function key() {
  const raw = process.env.CREDENTIAL_VAULT_KEY;
  if (!raw) throw new Error("vault_not_configured");
  const k = Buffer.from(raw, "base64");
  if (k.length !== 32) throw new Error("vault_bad_key");
  return k;
}

export function vaultConfigured() {
  try {
    key();
    return true;
  } catch {
    return false;
  }
}

export type Credentials = { username: string; password: string };

export function encryptCredentials(c: Credentials) {
  const iv = randomBytes(12);
  const cipher = createCipheriv("aes-256-gcm", key(), iv);
  cipher.setAAD(AAD);
  const ct = Buffer.concat([cipher.update(JSON.stringify(c), "utf8"), cipher.final()]);
  return ["v1", iv.toString("base64"), cipher.getAuthTag().toString("base64"), ct.toString("base64")].join(".");
}

export function decryptCredentials(blob: string): Credentials {
  const [v, iv, tag, ct] = blob.split(".");
  if (v !== "v1" || !iv || !tag || !ct) throw new Error("vault_bad_blob");
  const d = createDecipheriv("aes-256-gcm", key(), Buffer.from(iv, "base64"));
  d.setAAD(AAD);
  d.setAuthTag(Buffer.from(tag, "base64"));
  const out = Buffer.concat([d.update(Buffer.from(ct, "base64")), d.final()]).toString("utf8");
  return JSON.parse(out) as Credentials;
}
