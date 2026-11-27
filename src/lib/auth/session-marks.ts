import "server-only";
import { cookies } from "next/headers";
import {
  KIND_COOKIE,
  markerCookieOptions,
  SEEN_COOKIE,
  type SessionKind,
} from "./session-policy";

/** Depois de entrar: regista o tipo de conta e começa a contar o tempo sem uso. */
export async function markSession(kind: SessionKind) {
  const store = await cookies();
  store.set(KIND_COOKIE, kind, markerCookieOptions(kind));
  store.set(SEEN_COOKIE, String(Date.now()), markerCookieOptions(kind));
}

/** Ao sair: apaga as marcas. */
export async function clearSessionMarks() {
  const store = await cookies();
  store.delete(KIND_COOKIE);
  store.delete(SEEN_COOKIE);
}
