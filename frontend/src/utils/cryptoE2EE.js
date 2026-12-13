/**
 * Client-side End-to-End Encryption (E2EE) utility using Web Crypto API (ECDH P-256 + AES-256-GCM).
 * Private keys are stored strictly in browser localStorage and never transmitted to the backend.
 * Note: For full production multi-device forward secrecy, migrate key agreement to Signal Protocol
 * (X3DH + Double Ratchet).
 */

const STORAGE_PREFIX = 'kord_e2ee_keys_';

function bufToBase64(buf) {
  const bytes = new Uint8Array(buf);
  let binary = '';
  for (let i = 0; i < bytes.byteLength; i += 1) {
    binary += String.fromCharCode(bytes[i]);
  }
  return btoa(binary);
}

function base64ToBuf(b64) {
  const binary = atob(b64);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i += 1) {
    bytes[i] = binary.charCodeAt(i);
  }
  return bytes.buffer;
}

export function hasLocalKeyPair(userId) {
  return Boolean(localStorage.getItem(`${STORAGE_PREFIX}${userId}`));
}

export function getLocalKeyPair(userId) {
  const raw = localStorage.getItem(`${STORAGE_PREFIX}${userId}`);
  if (!raw) return null;
  try {
    return JSON.parse(raw);
  } catch {
    return null;
  }
}

export async function generateAndStoreKeyPair(userId) {
  const keyPair = await window.crypto.subtle.generateKey(
    { name: 'ECDH', namedCurve: 'P-256' },
    true,
    ['deriveKey']
  );

  const publicJwk = await window.crypto.subtle.exportKey('jwk', keyPair.publicKey);
  const privateJwk = await window.crypto.subtle.exportKey('jwk', keyPair.privateKey);
  const fingerprint = await computeKeyFingerprint(publicJwk);

  // Keep the previous key pairs so messages encrypted with them stay readable.
  const previous = getLocalKeyPair(userId);
  const history = previous ? [{ publicJwk: previous.publicJwk, privateJwk: previous.privateJwk }, ...(previous.previous || [])] : [];

  const record = {
    publicJwk,
    privateJwk,
    fingerprint,
    createdAt: new Date().toISOString(),
    previous: history.slice(0, 5),
  };

  localStorage.setItem(`${STORAGE_PREFIX}${userId}`, JSON.stringify(record));
  return record;
}

/** Create a new device key pair and publish its public half. Used by every E2EE screen. */
export async function publishNewKeyPair(userId, updateProfile) {
  const record = await generateAndStoreKeyPair(userId);
  await updateProfile({ e2eePublicKey: record.publicJwk });
  return record;
}

/** Reuse the stored key pair, or create and publish one when it is missing. */
export async function ensureE2EEKeyPair(userId, updateProfile) {
  if (hasLocalKeyPair(userId)) return { record: getLocalKeyPair(userId), created: false };
  return { record: await publishNewKeyPair(userId, updateProfile), created: true };
}

async function computeKeyFingerprint(publicJwk) {
  if (!publicJwk) return null;
  const normalized = JSON.stringify({
    crv: publicJwk.crv,
    kty: publicJwk.kty,
    x: publicJwk.x,
    y: publicJwk.y,
  });
  const digest = await window.crypto.subtle.digest(
    'SHA-256',
    new TextEncoder().encode(normalized)
  );
  const hex = Array.from(new Uint8Array(digest))
    .slice(0, 12)
    .map((b) => b.toString(16).padStart(2, '0').toUpperCase())
    .join('');
  return hex.match(/.{1,4}/g)?.join(' ') || hex;
}

async function deriveSharedAesKey(privateJwk, peerPublicJwk) {
  const privateKey = await window.crypto.subtle.importKey(
    'jwk',
    privateJwk,
    { name: 'ECDH', namedCurve: 'P-256' },
    false,
    ['deriveKey']
  );
  const peerPublicKey = await window.crypto.subtle.importKey(
    'jwk',
    peerPublicJwk,
    { name: 'ECDH', namedCurve: 'P-256' },
    false,
    []
  );
  return window.crypto.subtle.deriveKey(
    { name: 'ECDH', public: peerPublicKey },
    privateKey,
    { name: 'AES-GCM', length: 256 },
    false,
    ['encrypt', 'decrypt']
  );
}

export async function encryptForPeer(userId, peerPublicJwk, plaintext) {
  const local = getLocalKeyPair(userId);
  if (!local || !peerPublicJwk) return null;

  const aesKey = await deriveSharedAesKey(local.privateJwk, peerPublicJwk);
  const iv = window.crypto.getRandomValues(new Uint8Array(12));
  const encoded = new TextEncoder().encode(plaintext);
  const cipher = await window.crypto.subtle.encrypt({ name: 'AES-GCM', iv }, aesKey, encoded);

  return {
    alg: 'ECDH-P256-AES256GCM',
    iv: bufToBase64(iv.buffer),
    data: bufToBase64(cipher),
    senderPublicJwk: local.publicJwk,
  };
}

export async function decryptFromPeer(userId, peerPublicJwk, envelope) {
  const local = getLocalKeyPair(userId);
  if (!local || !envelope?.iv || !envelope?.data) return null;
  // The key stored in the message is the one that was really used to encrypt it.
  const senderKey = envelope.senderPublicJwk || peerPublicJwk;
  if (!senderKey) return null;

  const privateKeys = [local.privateJwk, ...(local.previous || []).map((k) => k.privateJwk)].filter(
    Boolean
  );

  for (const privateJwk of privateKeys) {
    try {
      const aesKey = await deriveSharedAesKey(privateJwk, senderKey);
      const plainBuf = await window.crypto.subtle.decrypt(
        { name: 'AES-GCM', iv: new Uint8Array(base64ToBuf(envelope.iv)) },
        aesKey,
        base64ToBuf(envelope.data)
      );
      return new TextDecoder().decode(plainBuf);
    } catch {
      // try the next stored key pair
    }
  }
  return '[Unable to decrypt with current local key]';
}
