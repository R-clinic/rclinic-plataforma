/** "+351234000000" → "234 000 000" (números portugueses); outros ficam como estão. */
export function formatPhonePt(e164: string | null | undefined): string | null {
  if (!e164) return null;
  const m = /^\+351(\d{3})(\d{3})(\d{3})$/.exec(e164);
  return m ? `${m[1]} ${m[2]} ${m[3]}` : e164;
}

const dayMonth = new Intl.DateTimeFormat("pt-PT", {
  timeZone: "UTC",
  day: "numeric",
  month: "long",
});

/** Até quando vale uma promoção ("Até 31 de dezembro"), ou null se não tem fim. */
export function promoUntil(endsOn: string | null): string | null {
  return endsOn
    ? `Até ${dayMonth.format(new Date(`${endsOn}T00:00:00Z`))}`
    : null;
}

/** Textos das especialidades (factuais; ver dúvidas 24–25). */
export const DISCIPLINE_TEXT: Record<string, string> = {
  physio:
    "Avaliação e tratamento de dores e lesões, e reabilitação depois de uma lesão ou cirurgia.",
  pilates:
    "Aulas em grupos pequenos, com horário fixo semanal, em dois estúdios próprios.",
  speech:
    "Avaliação e acompanhamento da comunicação, linguagem, fala e deglutição.",
  psychology: "Consultas de psicologia para crianças, jovens e adultos.",
  nutrition: "Consultas de nutrição e acompanhamento alimentar.",
};

/** Página de uma especialidade no site. O Pilates tem página própria (/pilates). */
export function specialtyPath(slug: string): string {
  return slug === "pilates" ? "/pilates" : `/especialidades/${slug}`;
}

/** Endereço de especialidade válido (o mesmo formato que a base de dados aceita). */
export const SPECIALTY_SLUG = /^[a-z0-9]+(-[a-z0-9]+)*$/;

/** Texto com linhas em branco → parágrafos (as linhas simples ficam no mesmo parágrafo). */
export function paragraphs(text: string | null | undefined): string[] {
  return (text ?? "")
    .split(/\n\s*\n/)
    .map((p) => p.trim())
    .filter(Boolean);
}

/**
 * «Marcar» com a especialidade já escolhida: a área de cliente mostra logo os serviços dela.
 * O Pilates marca-se na área de cliente própria (aulas), por isso vai para a entrada.
 */
export function bookingPath(
  slug: string | null,
  staffId?: string | null,
): string {
  if (!slug || slug === "pilates" || !SPECIALTY_SLUG.test(slug))
    return "/cliente";
  const staff = staffId && UUID.test(staffId) ? `&profissional=${staffId}` : "";
  return `/cliente/marcar?especialidade=${slug}${staff}`;
}

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/;
