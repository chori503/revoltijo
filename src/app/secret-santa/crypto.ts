/**
 * Cifrado de las asignaciones con AES-GCM (Web Crypto, nativo del navegador).
 *
 * La clave se genera en el navegador del anfitrión y solo viaja en el link,
 * después del "#". Esa parte del link nunca se manda a ningún servidor,
 * así que Firestore guarda las asignaciones sin poder leerlas.
 */

const textEncoder = new TextEncoder();
const textDecoder = new TextDecoder();

export interface Encrypted {
  iv: string;
  data: string;
}

export async function generateKey(): Promise<string> {
  const bytes = crypto.getRandomValues(new Uint8Array(16));
  return toBase64Url(bytes);
}

export async function encrypt(text: string, key: string): Promise<Encrypted> {
  const cryptoKey = await importKey(key);
  const iv = crypto.getRandomValues(new Uint8Array(12));
  const data = await crypto.subtle.encrypt({ name: 'AES-GCM', iv }, cryptoKey, textEncoder.encode(text));
  return { iv: toBase64Url(iv), data: toBase64Url(new Uint8Array(data)) };
}

export async function decrypt(encrypted: Encrypted, key: string): Promise<string> {
  const cryptoKey = await importKey(key);
  const text = await crypto.subtle.decrypt(
    { name: 'AES-GCM', iv: fromBase64Url(encrypted.iv) },
    cryptoKey,
    fromBase64Url(encrypted.data)
  );
  return textDecoder.decode(text);
}

function importKey(key: string): Promise<CryptoKey> {
  return crypto.subtle.importKey('raw', fromBase64Url(key), 'AES-GCM', false, ['encrypt', 'decrypt']);
}

function toBase64Url(bytes: Uint8Array): string {
  let bin = '';
  bytes.forEach(b => (bin += String.fromCharCode(b)));
  return btoa(bin).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}

function fromBase64Url(text: string): Uint8Array<ArrayBuffer> {
  const base64 = text.replace(/-/g, '+').replace(/_/g, '/');
  const bin = atob(base64 + '='.repeat((4 - (base64.length % 4)) % 4));
  const bytes = new Uint8Array(new ArrayBuffer(bin.length));
  for (let i = 0; i < bin.length; i++) {
    bytes[i] = bin.charCodeAt(i);
  }
  return bytes;
}
