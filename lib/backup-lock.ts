// Password-locked backup files. Browser WebCrypto only: AES-GCM 256 with a PBKDF2-SHA256 key.
// Nothing leaves the phone. A forgotten password cannot be recovered, by design.
const MAGIC = '{"hisabflow":"locked-backup"';
const ITER = 310_000;
export const MIN_PASSWORD = 6;

function toB64(bytes: Uint8Array): string {
  let out = '';
  for (let i = 0; i < bytes.length; i += 0x8000) out += String.fromCharCode(...bytes.subarray(i, i + 0x8000));
  return btoa(out);
}
function fromB64(text: string): Uint8Array<ArrayBuffer> {
  const bin = atob(text);
  const out = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) out[i] = bin.charCodeAt(i);
  return out;
}

async function keyFor(password: string, salt: Uint8Array<ArrayBuffer>, iter: number): Promise<CryptoKey> {
  const base = await crypto.subtle.importKey('raw', new TextEncoder().encode(password), 'PBKDF2', false, ['deriveKey']);
  return crypto.subtle.deriveKey({ name: 'PBKDF2', hash: 'SHA-256', salt, iterations: iter }, base, { name: 'AES-GCM', length: 256 }, false, ['encrypt', 'decrypt']);
}

/** Wrap a plain JSON backup in a password-locked JSON file. */
export async function lockBackup(blob: Blob, password: string): Promise<Blob> {
  const salt = crypto.getRandomValues(new Uint8Array(16));
  const iv = crypto.getRandomValues(new Uint8Array(12));
  const key = await keyFor(password, salt, ITER);
  const data = new Uint8Array(await crypto.subtle.encrypt({ name: 'AES-GCM', iv }, key, await blob.arrayBuffer()));
  const head = `${MAGIC},"v":1,"kdf":"PBKDF2-SHA256","iter":${ITER},"salt":"${toB64(salt)}","iv":"${toB64(iv)}","data":"`;
  return new Blob([head, toB64(data), '"}'], { type: 'application/json' });
}

export async function isLockedBackup(file: Blob): Promise<boolean> {
  return (await file.slice(0, MAGIC.length).text()) === MAGIC;
}

/** Returns the plain backup as a File. Throws Error('BAD_PASSWORD') for a wrong password or damaged file. */
export async function unlockBackup(file: File, password: string): Promise<File> {
  if (file.size > 360 * 1024 * 1024) throw Error('BACKUP_LIMIT');
  let parsed: { v?: number; iter?: number; salt?: string; iv?: string; data?: string };
  try {
    parsed = JSON.parse(await file.text());
  } catch {
    throw Error('BAD_PASSWORD');
  }
  if (parsed.v !== 1 || !parsed.salt || !parsed.iv || !parsed.data || !Number.isSafeInteger(parsed.iter) || (parsed.iter ?? 0) < 100_000 || (parsed.iter ?? 0) > 5_000_000) throw Error('BAD_PASSWORD');
  try {
    const key = await keyFor(password, fromB64(parsed.salt), parsed.iter as number);
    const plain = await crypto.subtle.decrypt({ name: 'AES-GCM', iv: fromB64(parsed.iv) }, key, fromB64(parsed.data));
    return new File([plain], file.name.replace(/-locked/, ''), { type: 'application/json' });
  } catch {
    throw Error('BAD_PASSWORD');
  }
}
