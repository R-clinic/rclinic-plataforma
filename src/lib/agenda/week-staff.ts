/**
 * Semana com uma coluna por profissional em cada dia (pedido do Rodrigo, 2026-12-22).
 * Cada dia leva as pessoas à vista pela ordem da agenda; cada coluna recebe só as marcações e
 * os bloqueios (ausências, aulas de Pilates, tempo bloqueado) dessa pessoa nesse dia.
 */
export type WeekStaffColumn<A, B> = {
  day: string;
  staffId: string;
  /** Primeira coluna do dia (linha mais grossa à esquerda e o nome do dia por cima). */
  first: boolean;
  items: A[];
  blocks: B[];
};

export function weekStaffColumns<
  A extends { dateKey: string; staffId: string },
  B extends { dateKey: string; staffId: string | null },
>(
  days: string[],
  staffIds: string[],
  items: A[],
  blocks: B[],
): WeekStaffColumn<A, B>[] {
  const key = (d: string, s: string | null) => `${d}|${s}`;
  const byCell = new Map<string, A[]>();
  for (const a of items) {
    const k = key(a.dateKey, a.staffId);
    byCell.set(k, [...(byCell.get(k) ?? []), a]);
  }
  const blocksByCell = new Map<string, B[]>();
  for (const b of blocks) {
    if (!b.staffId) continue;
    const k = key(b.dateKey, b.staffId);
    blocksByCell.set(k, [...(blocksByCell.get(k) ?? []), b]);
  }
  return days.flatMap((day) =>
    staffIds.map((staffId, i) => ({
      day,
      staffId,
      first: i === 0,
      items: byCell.get(key(day, staffId)) ?? [],
      blocks: blocksByCell.get(key(day, staffId)) ?? [],
    })),
  );
}

/** No telemóvel vê-se um dia de cada vez: hoje, se estiver na semana, senão o primeiro. */
export function defaultMobileDay(days: string[], today: string): string {
  return days.includes(today) ? today : days[0];
}
