/**
 * Cifrado de las asignaciones con AES-GCM (Web Crypto, nativo del navegador).
 *
 * La clave se genera en el navegador del anfitrión y solo viaja en el link,
 * después del "#". Esa parte del link nunca se manda a ningún servidor,
 * así que Firestore guarda las asignaciones sin poder leerlas.
 *
 * La clave del link es corta (12 caracteres, ~59 bits) para que el link sea amigable.
 * PBKDF2 la estira a una clave AES de 128 bits y hace lento probar claves a la fuerza.
 */
import { shortId } from './draw';

const textEncoder = new TextEncoder();
const textDecoder = new TextDecoder();

const KEY_LENGTH = 12;
/** Las salas creadas antes usaban la clave AES completa en el link (16 bytes en base64url) */
const LEGACY_KEY_LENGTH = 22;
const PBKDF2_SALT = textEncoder.encode('revoltijo/secret-santa');
const PBKDF2_ITERATIONS = 150_000;

export interface Encrypted {
  iv: string;
  data: string;
}

/** Se deriva una sola vez por clave aunque se cifren muchos nombres */
const derivedKeys = new Map<string, Promise<CryptoKey>>();

export function generateKey(): string {
  return shortId(KEY_LENGTH);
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
  let cached = derivedKeys.get(key);
  if (!cached) {
    cached = key.length === LEGACY_KEY_LENGTH ? importRawKey(key) : deriveKey(key);
    derivedKeys.set(key, cached);
  }
  return cached;
}

function importRawKey(key: string): Promise<CryptoKey> {
  return crypto.subtle.importKey('raw', fromBase64Url(key), 'AES-GCM', false, ['encrypt', 'decrypt']);
}

async function deriveKey(key: string): Promise<CryptoKey> {
  const material = await crypto.subtle.importKey('raw', textEncoder.encode(key), 'PBKDF2', false, ['deriveKey']);
  return crypto.subtle.deriveKey(
    { name: 'PBKDF2', salt: PBKDF2_SALT, iterations: PBKDF2_ITERATIONS, hash: 'SHA-256' },
    material,
    { name: 'AES-GCM', length: 128 },
    false,
    ['encrypt', 'decrypt']
  );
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
