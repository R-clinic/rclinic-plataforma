/**
 * Hora escrita à mão → "HH:MM" (24 h). Aceita "9", "930", "9:30", "09h30", "14.15".
 * Devolve null se não for uma hora válida. Usado pelo campo de hora próprio
 * (`TimeInput`), que não depende da língua do computador (sem AM/PM).
 */
export function parseTimeText(text: string): string | null {
  const t = text.trim().toLowerCase().replace(/\s+/g, "");
  if (!t) return null;
  let h: string;
  let m: string;
  const sep = t.match(/^(\d{1,2})[:h.,](\d{0,2})$/);
  if (sep) {
    h = sep[1];
    m = sep[2] || "0";
    if (sep[2]?.length === 1) m = `${sep[2]}0`;
  } else if (/^\d{1,4}$/.test(t)) {
    if (t.length <= 2) {
      h = t;
      m = "0";
    } else {
      h = t.slice(0, t.length - 2);
      m = t.slice(-2);
    }
  } else return null;
  const hh = Number(h);
  const mm = Number(m);
  if (hh > 23 || mm > 59) return null;
  return `${String(hh).padStart(2, "0")}:${String(mm).padStart(2, "0")}`;
}
