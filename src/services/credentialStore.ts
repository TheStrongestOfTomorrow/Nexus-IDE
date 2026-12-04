import { openDB, type IDBPDatabase } from 'idb';
import { safeJsonParse } from '../lib/utils';

/**
 * Encrypted, origin-local storage for BYOK credentials.
 *
 * The AES-GCM key is generated once and stored as a non-extractable CryptoKey
 * in IndexedDB, so the keys never sit in localStorage as plain text. This is
 * not a defence against XSS (the app must be able to decrypt its own keys) but
 * it removes the easy "read every key from localStorage" path.
 */

const DB_NAME = 'nexus-credentials';
const STORE = 'credentials';
const KEY_ID = 'encryption-key';
const API_KEYS_ID = 'api-keys';

interface EncryptedRecord {
  iv: number[];
  data: number[];
}

let dbPromise: Promise<IDBPDatabase> | null = null;

function getDb(): Promise<IDBPDatabase> {
  if (!dbPromise) {
    dbPromise = openDB(DB_NAME, 1, {
      upgrade(db) {
        if (!db.objectStoreNames.contains(STORE)) {
          db.createObjectStore(STORE);
        }
      },
    });
  }
  return dbPromise;
}

async function getEncryptionKey(): Promise<CryptoKey> {
  const db = await getDb();
  const existing = (await db.get(STORE, KEY_ID)) as CryptoKey | undefined;
  if (existing) return existing;

  const key = await crypto.subtle.generateKey(
    { name: 'AES-GCM', length: 256 },
    false,
    ['encrypt', 'decrypt'],
  );
  await db.put(STORE, key, KEY_ID);
  return key;
}

export async function loadApiKeys(): Promise<Record<string, string> | null> {
  // One-time migration from the old plaintext localStorage entry. The entry
  // is only removed after a successful encrypted save (see saveApiKeys).
  const legacy = localStorage.getItem('nexus_api_keys');
  if (legacy) {
    const parsed = safeJsonParse<Record<string, string> | null>(legacy, null);
    if (parsed && typeof parsed === 'object') return parsed;
    localStorage.removeItem('nexus_api_keys');
  }

  if (!globalThis.crypto?.subtle) return null;

  try {
    const db = await getDb();
    const record = (await db.get(STORE, API_KEYS_ID)) as EncryptedRecord | undefined;
    if (!record) return null;

    const key = await getEncryptionKey();
    const plaintext = await crypto.subtle.decrypt(
      { name: 'AES-GCM', iv: new Uint8Array(record.iv) },
      key,
      new Uint8Array(record.data),
    );
    return JSON.parse(new TextDecoder().decode(plaintext)) as Record<string, string>;
  } catch (error) {
    console.warn('Unable to decrypt stored API keys:', error);
    return null;
  }
}

export async function saveApiKeys(keys: Record<string, string>): Promise<void> {
  if (!globalThis.crypto?.subtle) return;

  try {
    const key = await getEncryptionKey();
    const iv = crypto.getRandomValues(new Uint8Array(12));
    const ciphertext = await crypto.subtle.encrypt(
      { name: 'AES-GCM', iv },
      key,
      new TextEncoder().encode(JSON.stringify(keys)),
    );

    const record: EncryptedRecord = {
      iv: Array.from(iv),
      data: Array.from(new Uint8Array(ciphertext)),
    };
    const db = await getDb();
    await db.put(STORE, record, API_KEYS_ID);
    localStorage.removeItem('nexus_api_keys');
  } catch (error) {
    console.warn('Unable to persist API keys securely:', error);
  }
}
