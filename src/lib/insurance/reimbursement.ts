/**
 * Declaração para reembolso: as sessões feitas num período, com o código do serviço
 * (se houver), o valor pago e o n.º da fatura-recibo. Nada clínico (sem diagnóstico).
 */

export type ReimbursementSession = {
  id: string;
  startsAt: string;
  serviceName: string;
  code: string | null;
  packId: string | null;
};

export type ReimbursementPayment = {
  appointmentId: string | null;
  packId: string | null;
  amountCents: number;
  paidOn: string;
  invoiceNumber: string | null;
};

export type ReimbursementRow = {
  id: string;
  startsAt: string;
  serviceName: string;
  code: string | null;
  /** Pago por esta sessão (sem pack). */
  paidCents: number;
  invoices: string[];
  /** Sessão de um pack: o valor está no pagamento do pack. */
  packName: string | null;
};

export type ReimbursementPack = {
  name: string;
  paidCents: number;
  invoices: string[];
};

export function buildReimbursement(
  sessions: ReimbursementSession[],
  payments: ReimbursementPayment[],
  packNames: Record<string, string>,
): {
  rows: ReimbursementRow[];
  packs: ReimbursementPack[];
  totalCents: number;
  /** Há sessões sem pagamento registado (o total não as inclui). */
  unpaid: number;
} {
  const uniq = (xs: (string | null)[]) => [
    ...new Set(xs.filter((x): x is string => Boolean(x))),
  ];
  const rows = [...sessions]
    .sort((a, b) => a.startsAt.localeCompare(b.startsAt))
    .map((s) => {
      const mine = s.packId
        ? []
        : payments.filter((p) => p.appointmentId === s.id);
      return {
        id: s.id,
        startsAt: s.startsAt,
        serviceName: s.serviceName,
        code: s.code,
        paidCents: mine.reduce((t, p) => t + p.amountCents, 0),
        invoices: uniq(mine.map((p) => p.invoiceNumber)),
        packName: s.packId ? (packNames[s.packId] ?? "Pack") : null,
      };
    });
  const packIds = uniq(sessions.map((s) => s.packId));
  const packs = packIds.map((id) => {
    const mine = payments.filter((p) => p.packId === id);
    return {
      name: packNames[id] ?? "Pack",
      paidCents: mine.reduce((t, p) => t + p.amountCents, 0),
      invoices: uniq(mine.map((p) => p.invoiceNumber)),
    };
  });
  const totalCents =
    rows.reduce((t, r) => t + r.paidCents, 0) +
    packs.reduce((t, p) => t + p.paidCents, 0);
  const unpaid = rows.filter((r) => !r.packName && r.paidCents === 0).length;
  return { rows, packs, totalCents, unpaid };
}
