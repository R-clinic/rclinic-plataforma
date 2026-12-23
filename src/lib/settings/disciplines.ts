/** Especialidades: validação do formulário e identificador interno a partir do nome. */

export type DisciplineInput = {
  name: string;
  shortLabel: string;
  description: string;
  /** Página da especialidade no site: «Em que podemos ajudar» (opcional). */
  forWhom?: string;
  /** Página da especialidade no site: «Como trabalhamos» (opcional). */
  approach?: string;
};

export const FOR_WHOM_MAX = 1000;
export const APPROACH_MAX = 2000;

/** Texto escrito pela equipa: sem espaços a mais e com, no máximo, uma linha em branco seguida. */
function tidy(t: string | undefined): string {
  return (t ?? "")
    .replace(/\r\n?/g, "\n")
    .split("\n")
    .map((l) => l.trim())
    .join("\n")
    .replace(/\n{3,}/g, "\n\n")
    .trim();
}

/** "Osteopatia Clínica" → "osteopatia_clinica" (só letras e _, como a base de dados exige). */
export function disciplineId(name: string, taken: string[]): string {
  const base =
    name
      .normalize("NFD")
      .replace(/[̀-ͯ]/g, "")
      .toLowerCase()
      .replace(/[^a-z]+/g, "_")
      .replace(/^_+|_+$/g, "")
      .slice(0, 26) || "esp";
  const safe = base.length < 2 ? `${base}_x` : base;
  if (!taken.includes(safe)) return safe;
  for (const suffix of ["_b", "_c", "_d", "_e", "_f", "_g", "_h"]) {
    if (!taken.includes(safe + suffix)) return safe + suffix;
  }
  return `${safe.slice(0, 20)}_${"abcdefghij"[taken.length % 10]}x`;
}

export function parseDiscipline(v: DisciplineInput):
  | {
      ok: true;
      row: {
        name: string;
        short_label: string;
        description: string | null;
        site_for_whom: string | null;
        site_approach: string | null;
      };
    }
  | { ok: false; message: string } {
  const name = v.name.trim().replace(/\s+/g, " ");
  if (name.length < 2 || name.length > 60)
    return { ok: false, message: "Nome entre 2 e 60 caracteres." };
  const label = v.shortLabel.trim().toUpperCase();
  if (!/^[A-ZÀ-Ý]{2,6}$/.test(label))
    return {
      ok: false,
      message: "Etiqueta com 2 a 6 letras (ex.: OSTEO), aparece na agenda.",
    };
  const description = v.description.trim();
  if (description.length > 300)
    return {
      ok: false,
      message: "Texto do site com no máximo 300 caracteres.",
    };
  const forWhom = tidy(v.forWhom);
  if (forWhom.length > FOR_WHOM_MAX)
    return {
      ok: false,
      message: `«Em que podemos ajudar» com no máximo ${FOR_WHOM_MAX} caracteres.`,
    };
  const approach = tidy(v.approach);
  if (approach.length > APPROACH_MAX)
    return {
      ok: false,
      message: `«Como trabalhamos» com no máximo ${APPROACH_MAX} caracteres.`,
    };
  return {
    ok: true,
    row: {
      name,
      short_label: label,
      description: description || null,
      site_for_whom: forWhom || null,
      site_approach: approach || null,
    },
  };
}
