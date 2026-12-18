// Generate VAPID P-256 keys with the Web Crypto API built into Deno.
// This avoids CommonJS/ESM interop issues with the Node-only web-push package.
// Generate once per APES environment. Never commit or share the private key.

function base64UrlToBytes(value: string): Uint8Array {
  const base64 = value.replace(/-/g, "+").replace(/_/g, "/");
  const padded = base64.padEnd(Math.ceil(base64.length / 4) * 4, "=");
  const binary = atob(padded);
  return Uint8Array.from(binary, (character) => character.charCodeAt(0));
}

function bytesToBase64Url(bytes: Uint8Array): string {
  let binary = "";
  for (const byte of bytes) binary += String.fromCharCode(byte);
  return btoa(binary)
    .replace(/\+/g, "-")
    .replace(/\//g, "_")
    .replace(/=+$/g, "");
}

const keyPair = await crypto.subtle.generateKey(
  { name: "ECDH", namedCurve: "P-256" },
  true,
  ["deriveBits"],
) as CryptoKeyPair;

const [publicJwk, privateJwk] = await Promise.all([
  crypto.subtle.exportKey("jwk", keyPair.publicKey),
  crypto.subtle.exportKey("jwk", keyPair.privateKey),
]);

if (!publicJwk.x || !publicJwk.y || !privateJwk.d) {
  throw new Error("Unable to export the generated P-256 key pair.");
}

const x = base64UrlToBytes(publicJwk.x);
const y = base64UrlToBytes(publicJwk.y);
const privateBytes = base64UrlToBytes(privateJwk.d);

if (x.length !== 32 || y.length !== 32 || privateBytes.length !== 32) {
  throw new Error("Generated VAPID key lengths are invalid.");
}

// VAPID public keys use the 65-byte uncompressed P-256 point:
// 0x04 || x-coordinate || y-coordinate.
const publicBytes = new Uint8Array(65);
publicBytes[0] = 0x04;
publicBytes.set(x, 1);
publicBytes.set(y, 33);

const keys = {
  publicKey: bytesToBase64Url(publicBytes),
  privateKey: bytesToBase64Url(privateBytes),
};

if (
  base64UrlToBytes(keys.publicKey).length !== 65 ||
  base64UrlToBytes(keys.privateKey).length !== 32
) {
  throw new Error("Generated VAPID key lengths are invalid.");
}

console.log(JSON.stringify(keys, null, 2));
