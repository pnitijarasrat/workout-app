// Web Push encryption (RFC 8291, aes128gcm) and VAPID signing (RFC 8292) with Web Crypto only.
const enc = new TextEncoder();
export const b64 = b => btoa(String.fromCharCode(...new Uint8Array(b))).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
const unb64 = s => Uint8Array.from(atob(s.replace(/-/g, "+").replace(/_/g, "/")), c => c.charCodeAt(0));
const cat = (...parts) => new Uint8Array(parts.flatMap(p => [...new Uint8Array(p)]));
const EC = { name: "ECDH", namedCurve: "P-256" }, SIGN = { name: "ECDSA", namedCurve: "P-256" };

async function hkdf(salt, ikm, info, bytes) {
  const k = await crypto.subtle.importKey("raw", ikm, "HKDF", false, ["deriveBits"]);
  return crypto.subtle.deriveBits({ name: "HKDF", hash: "SHA-256", salt, info }, k, bytes * 8);
}

export async function encrypt(text, keys) {
  const theirs = unb64(keys.p256dh), salt = crypto.getRandomValues(new Uint8Array(16));
  const pair = await crypto.subtle.generateKey(EC, true, ["deriveBits"]);
  const ours = await crypto.subtle.exportKey("raw", pair.publicKey);
  const shared = await crypto.subtle.deriveBits({ name: "ECDH", public: await crypto.subtle.importKey("raw", theirs, EC, false, []) }, pair.privateKey, 256);
  const ikm = await hkdf(unb64(keys.auth), shared, cat(enc.encode("WebPush: info\0"), theirs, ours), 32);
  const cek = await crypto.subtle.importKey("raw", await hkdf(salt, ikm, enc.encode("Content-Encoding: aes128gcm\0"), 16), "AES-GCM", false, ["encrypt"]);
  const iv = await hkdf(salt, ikm, enc.encode("Content-Encoding: nonce\0"), 12);
  const sealed = await crypto.subtle.encrypt({ name: "AES-GCM", iv }, cek, cat(enc.encode(text), [2]));
  return cat(salt, [0, 0, 16, 0], [65], ours, sealed);
}

export async function newVapid() {
  const pair = await crypto.subtle.generateKey(SIGN, true, ["sign", "verify"]);
  return { publicKey: b64(await crypto.subtle.exportKey("raw", pair.publicKey)), privateJwk: await crypto.subtle.exportKey("jwk", pair.privateKey) };
}

export async function vapidHeader(endpoint, { publicKey, privateJwk }, subject) {
  const part = o => b64(enc.encode(JSON.stringify(o)));
  const unsigned = part({ typ: "JWT", alg: "ES256" }) + "." + part({ aud: new URL(endpoint).origin, exp: Math.floor(Date.now() / 1000) + 12 * 3600, sub: subject });
  const k = await crypto.subtle.importKey("jwk", privateJwk, SIGN, false, ["sign"]);
  const sig = await crypto.subtle.sign({ name: "ECDSA", hash: "SHA-256" }, k, enc.encode(unsigned));
  return `vapid t=${unsigned}.${b64(sig)}, k=${publicKey}`;
}
