/**
 * Fatura para o seguro: o total divide-se pelas sessões e cada sessão em partes iguais
 * pelos códigos da credencial (decisão do Rodrigo); o primeiro código leva os cêntimos
 * que sobram. A BD faz a mesma conta (`private.invoice_code_lines`) — isto é a pré-visualização.
 */
export type CodePreviewLine = {
  code: string;
  label: string;
  qty: number;
  unitCents: number;
};

export function splitByCodes(
  totalCents: number,
  sessions: number,
  codes: { code: string; label: string }[],
): { ok: true; lines: CodePreviewLine[] } | { ok: false; message: string } {
  if (!Number.isInteger(sessions) || sessions < 1 || sessions > 200)
    return { ok: false, message: "O n.º de sessões vai de 1 a 200." };
  if (!codes.length)
    return { ok: false, message: "A credencial não tem códigos." };
  if (totalCents % sessions !== 0)
    return {
      ok: false,
      message:
        "O total não se divide certo pelo n.º de sessões: confirma as sessões ou os pagamentos escolhidos.",
    };
  const per = totalCents / sessions;
  const base = Math.floor(per / codes.length);
  if (base < 1)
    return {
      ok: false,
      message: "O valor da sessão é pequeno demais para os códigos.",
    };
  return {
    ok: true,
    lines: codes.map((c, i) => ({
      code: c.code,
      label: c.label,
      qty: sessions,
      unitCents: i === 0 ? per - base * (codes.length - 1) : base,
    })),
  };
}
