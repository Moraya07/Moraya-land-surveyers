
import type { Env } from '../types/env';
import { AppError } from './errors';

const textEncoder = new TextEncoder();
const textDecoder = new TextDecoder();

const AES_VERSION = 'v1:';
const IV_LENGTH = 12;
const AES_KEY_LENGTH = 32;
const GCM_TAG_LENGTH = 16;

/**
 * Converts bytes to an independent ArrayBuffer.
 */
function toArrayBuffer(bytes: Uint8Array): ArrayBuffer {
  const copy = new Uint8Array(bytes.length);
  copy.set(bytes);
  return copy.buffer;
}

/**
 * Encodes bytes as Base64 without Node.js Buffer.
 */
function encodeBase64(bytes: Uint8Array): string {
  let binary = '';

  for (let index = 0; index < bytes.length; index += 1) {
    binary += String.fromCharCode(bytes[index] ?? 0);
  }

  return btoa(binary);
}

/**
 * Decodes Base64 without Node.js Buffer.
 */
function decodeBase64(value: string): Uint8Array {
  try {
    const binary = atob(value);
    const bytes = new Uint8Array(binary.length);

    for (let index = 0; index < binary.length; index += 1) {
      bytes[index] = binary.charCodeAt(index);
    }

    return bytes;
  } catch {
    throw AppError.internal();
  }
}

/**
 * Loads and validates a 32-byte AES encryption key.
 */
async function getEncryptionKey(env: Env): Promise<CryptoKey> {
  const rawKey = decodeBase64(env.AADHAAR_ENC_KEY);

  if (rawKey.length !== AES_KEY_LENGTH) {
    throw AppError.internal();
  }

  return crypto.subtle.importKey(
    'raw',
    toArrayBuffer(rawKey),
    { name: 'AES-GCM' },
    false,
    ['encrypt', 'decrypt'],
  );
}

/**
 * Loads and validates a 32-byte HMAC hashing key.
 */
async function getHashKey(env: Env): Promise<CryptoKey> {
  const rawKey = decodeBase64(env.AADHAAR_HASH_KEY);

  if (rawKey.length !== AES_KEY_LENGTH) {
    throw AppError.internal();
  }

  return crypto.subtle.importKey(
    'raw',
    toArrayBuffer(rawKey),
    {
      name: 'HMAC',
      hash: 'SHA-256',
    },
    false,
    ['sign'],
  );
}

/**
 * Validates an Aadhaar number in its canonical 12-digit form.
 */
function assertAadhaar(plain12: string): void {
  if (!/^\d{12}$/.test(plain12)) {
    throw AppError.validation({
      aadhaar: ['Enter a valid 12-digit Aadhaar number.'],
    });
  }
}

/**
 * Encrypts a 12-digit Aadhaar number using AES-256-GCM.
 *
 * Stored format:
 * v1:Base64(12-byte IV || ciphertext with authentication tag)
 */
export async function encryptAadhaar(
  env: Env,
  plain12: string,
): Promise<string> {
  assertAadhaar(plain12);

  try {
    const key = await getEncryptionKey(env);

    const iv = new Uint8Array(IV_LENGTH);
    crypto.getRandomValues(iv);

    const plaintext = textEncoder.encode(plain12);

    const ciphertext = await crypto.subtle.encrypt(
      {
        name: 'AES-GCM',
        iv: toArrayBuffer(iv),
      },
      key,
      toArrayBuffer(plaintext),
    );

    const encryptedBytes = new Uint8Array(
      IV_LENGTH + ciphertext.byteLength,
    );

    encryptedBytes.set(iv, 0);
    encryptedBytes.set(
      new Uint8Array(ciphertext),
      IV_LENGTH,
    );

    return `${AES_VERSION}${encodeBase64(encryptedBytes)}`;
  } catch (error) {
    if (error instanceof AppError) {
      throw error;
    }

    throw AppError.internal();
  }
}

/**
 * Decrypts a stored Aadhaar value.
 *
 * Rejects unknown version prefixes and malformed ciphertext.
 */
export async function decryptAadhaar(
  env: Env,
  stored: string,
): Promise<string> {
  if (!stored.startsWith(AES_VERSION)) {
    throw AppError.internal();
  }

  try {
    const encryptedBytes = decodeBase64(
      stored.slice(AES_VERSION.length),
    );

    if (
      encryptedBytes.length <
      IV_LENGTH + GCM_TAG_LENGTH
    ) {
      throw AppError.internal();
    }

    const iv = encryptedBytes.slice(0, IV_LENGTH);
    const ciphertext = encryptedBytes.slice(IV_LENGTH);

    const key = await getEncryptionKey(env);

    const plaintext = await crypto.subtle.decrypt(
      {
        name: 'AES-GCM',
        iv: toArrayBuffer(iv),
      },
      key,
      toArrayBuffer(ciphertext),
    );

    const result = textDecoder.decode(plaintext);

    assertAadhaar(result);

    return result;
  } catch (error) {
    if (error instanceof AppError) {
      throw error;
    }

    // Do not expose cryptographic or authentication details.
    throw AppError.internal();
  }
}

/**
 * Creates a deterministic HMAC-SHA-256 hash of a 12-digit Aadhaar.
 *
 * Returns a lowercase hexadecimal digest.
 */
export async function hashAadhaar(
  env: Env,
  plain12: string,
): Promise<string> {
  assertAadhaar(plain12);

  try {
    const key = await getHashKey(env);

    const digest = await crypto.subtle.sign(
      'HMAC',
      key,
      toArrayBuffer(textEncoder.encode(plain12)),
    );

    return Array.from(new Uint8Array(digest))
      .map((byte) => byte.toString(16).padStart(2, '0'))
      .join('');
  } catch (error) {
    if (error instanceof AppError) {
      throw error;
    }

    throw AppError.internal();
  }
}

/**
 * Masks an Aadhaar number using its final four digits.
 *
 * Example:
 * maskAadhaar('1234') -> 'XXXX XXXX 1234'
 */
export function maskAadhaar(last4: string): string {
  if (!/^\d{4}$/.test(last4)) {
    throw AppError.validation({
      aadhaar: ['The final four Aadhaar digits are invalid.'],
    });
  }

  return `XXXX XXXX ${last4}`;
}

/**
 * Extracts the final four digits from a 12-digit Aadhaar number.
 */
export function last4Of(plain12: string): string {
  assertAadhaar(plain12);

  return plain12.slice(-4);
}
