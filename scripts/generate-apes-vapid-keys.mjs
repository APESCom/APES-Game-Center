#!/usr/bin/env node
"use strict";

// Generates a VAPID P-256 key pair using Node.js built-ins only.
// Run locally on a trusted machine. Never commit or share the private key.
const { generateKeyPairSync } = require("node:crypto");

const { publicKey, privateKey } = generateKeyPairSync("ec", {
  namedCurve: "prime256v1",
});

const publicJwk = publicKey.export({ format: "jwk" });
const privateJwk = privateKey.export({ format: "jwk" });

if (!publicJwk.x || !publicJwk.y || !privateJwk.d) {
  throw new Error("Unable to export the generated P-256 key pair.");
}

const publicKeyBase64Url = Buffer.concat([
  Buffer.from([0x04]),
  Buffer.from(publicJwk.x, "base64url"),
  Buffer.from(publicJwk.y, "base64url"),
]).toString("base64url");

const privateKeyBase64Url = Buffer.from(privateJwk.d, "base64url").toString("base64url");

if (
  Buffer.from(publicKeyBase64Url, "base64url").length !== 65 ||
  Buffer.from(privateKeyBase64Url, "base64url").length !== 32
) {
  throw new Error("Generated VAPID key lengths are invalid.");
}

process.stdout.write(JSON.stringify({
  publicKey: publicKeyBase64Url,
  privateKey: privateKeyBase64Url,
  subject: "https://apesone.com",
}, null, 2) + "\n");
