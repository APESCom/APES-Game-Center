#!/usr/bin/env node
"use strict";

// Generates a VAPID P-256 key pair using Node.js built-ins only.
// Run locally on a trusted machine. Never commit or share the private key.
import { generateKeyPairSync } from "node:crypto";

const { publicKey, privateKey } = generateKeyPairSync("ec", {
  namedCurve: "prime256v1",
});

const publicJwk = publicKey.export({ format: "jwk" });
const privateJwk = privateKey.export({ format: "jwk" });

if (!publicJwk.x || !publicJwk.y || !privateJwk.d) {
  throw new Error("Unable to export the generated P-256 key pair.");
}

const publicBytes = Buffer.concat([
  Buffer.from([0x04]),
  Buffer.from(publicJwk.x, "base64url"),
  Buffer.from(publicJwk.y, "base64url"),
]);
const privateBytes = Buffer.from(privateJwk.d, "base64url");

if (publicBytes.length !== 65 || privateBytes.length !== 32) {
  throw new Error("Generated VAPID key lengths are invalid.");
}

process.stdout.write(JSON.stringify({
  publicKey: publicBytes.toString("base64url"),
  privateKey: privateBytes.toString("base64url"),
}, null, 2) + "\n");
