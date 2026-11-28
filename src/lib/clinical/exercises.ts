import type { ExerciseItem } from "./types";

const int = (v: unknown, min: number, max: number) => {
  if (v === null || v === undefined || v === "") return null;
  const n = Number(v);
  return Number.isInteger(n) && n >= min && n <= max ? n : NaN;
};
const text = (v: unknown, max: number) => {
  const t = String(v ?? "").trim();
  return t ? t.slice(0, max) : null;
};

/** Só endereços https (ex.: vídeo no YouTube). */
export function cleanVideoUrl(v: unknown): string | null | false {
  const t = String(v ?? "").trim();
  if (!t) return null;
  try {
    const u = new URL(t);
    return u.protocol === "https:" && t.length <= 500 ? u.toString() : false;
  } catch {
    return false;
  }
}

/** Valida os exercícios de um plano (1 a 30). */
export function parsePlanItems(
  raw: unknown,
): { ok: true; items: ExerciseItem[] } | { ok: false; message: string } {
  if (!Array.isArray(raw) || raw.length === 0)
    return { ok: false, message: "Acrescenta pelo menos um exercício." };
  if (raw.length > 30)
    return { ok: false, message: "No máximo 30 exercícios." };
  const items: ExerciseItem[] = [];
  for (const [i, r] of raw.entries()) {
    const name = String(r?.name ?? "").trim();
    if (name.length < 2 || name.length > 120)
      return { ok: false, message: `Exercício ${i + 1}: escreve o nome.` };
    const sets = int(r?.sets, 1, 20);
    const reps = int(r?.reps, 1, 200);
    const hold = int(r?.hold_seconds, 1, 600);
    if ([sets, reps, hold].some((n) => Number.isNaN(n)))
      return {
        ok: false,
        message: `Exercício ${i + 1}: séries 1–20, repetições 1–200, manter 1–600 s.`,
      };
    const video = cleanVideoUrl(r?.video_url);
    if (video === false)
      return {
        ok: false,
        message: `Exercício ${i + 1}: o vídeo tem de ser um endereço https.`,
      };
    const exerciseId =
      typeof r?.exercise_id === "string" &&
      /^[0-9a-f-]{36}$/i.test(r.exercise_id)
        ? r.exercise_id
        : null;
    items.push({
      exercise_id: exerciseId,
      name,
      instructions: text(r?.instructions, 3000),
      video_url: video,
      sets,
      reps,
      hold_seconds: hold,
      frequency: text(r?.frequency, 80),
      notes: text(r?.notes, 500),
    });
  }
  return { ok: true, items };
}

/** "3 × 10 · manter 20 s · 2x/dia" */
export function doseText(
  i: Pick<ExerciseItem, "sets" | "reps" | "hold_seconds" | "frequency">,
): string {
  const parts: string[] = [];
  if (i.sets && i.reps) parts.push(`${i.sets} × ${i.reps}`);
  else if (i.sets) parts.push(`${i.sets} séries`);
  else if (i.reps) parts.push(`${i.reps} repetições`);
  if (i.hold_seconds) parts.push(`manter ${i.hold_seconds} s`);
  if (i.frequency) parts.push(i.frequency);
  return parts.join(" · ");
}
