import { createHmac } from "node:crypto";

/** Gera códigos de 6 algarismos como uma app de autenticação (RFC 6238, SHA-1, 30 s). */
const ALPHABET = "ABCDEFGHIJKLMNOPQRSTUVWXYZ234567";

function base32Decode(input: string): Buffer {
  let bits = "";
  for (const ch of input.replace(/=+$/, "").replace(/\s/g, "").toUpperCase()) {
    const v = ALPHABET.indexOf(ch);
    if (v >= 0) bits += v.toString(2).padStart(5, "0");
  }
  const bytes: number[] = [];
  for (let i = 0; i + 8 <= bits.length; i += 8)
    bytes.push(parseInt(bits.slice(i, i + 8), 2));
  return Buffer.from(bytes);
}

export function totp(
  secret: string,
  now = Date.now(),
  step = 30,
  digits = 6,
): string {
  const counter = Buffer.alloc(8);
  counter.writeBigUInt64BE(BigInt(Math.floor(now / 1000 / step)));
  const hmac = createHmac("sha1", base32Decode(secret))
    .update(counter)
    .digest();
  const offset = hmac[hmac.length - 1] & 0x0f;
  const value = (hmac.readUInt32BE(offset) & 0x7fffffff) % 10 ** digits;
  return value.toString().padStart(digits, "0");
}

/** Espera pela janela de 30 s seguinte (para não reutilizar um código). */
export async function waitForNextTotpWindow(step = 30): Promise<void> {
  const ms = step * 1000 - (Date.now() % (step * 1000)) + 750;
  await new Promise((r) => setTimeout(r, ms));
}
