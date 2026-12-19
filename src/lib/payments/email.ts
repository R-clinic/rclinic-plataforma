import { formatEuros } from "@/lib/money";
import { escapeHtml } from "@/lib/messages/text";
import { formatDateTime } from "@/lib/time/format";

/**
 * Email do pedido de pagamento (receção → cliente). Só o valor, a validade e o
 * link: **nada de serviço, especialidade ou profissional** (como nas outras mensagens).
 */
export function paymentRequestEmail(input: {
  firstName: string | null;
  amountCents: number;
  expiresAt: string;
  url: string;
}) {
  const name = (input.firstName ?? "").trim();
  const amount = formatEuros(input.amountCents);
  const until = formatDateTime(input.expiresAt);
  const lines = [
    name ? `Olá ${name},` : "Olá,",
    `Tem um pagamento de ${amount} à Rclinic.`,
    `Pode pagar por MB WAY ou referência Multibanco até ${until}, neste link:`,
  ];
  const tail =
    "Se já pagou na receção, ignore este email. A fatura-recibo segue depois de pagar.";
  const text = [...lines, input.url, tail].join("\n\n");
  const p = (s: string) =>
    `<p style="margin:0 0 14px;font-size:16px;line-height:1.5;color:#0b1f33">${s}</p>`;
  const html = `<!doctype html><html lang="pt-PT"><body style="margin:0;background:#f4f3ef;font-family:-apple-system,'Segoe UI',Roboto,Arial,sans-serif">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="background:#f4f3ef;padding:24px 12px"><tr><td align="center">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="max-width:520px;background:#ffffff;border-radius:18px;padding:28px">
<tr><td style="border-top:3px solid #c89d56;padding-top:18px">
<p style="margin:0 0 6px;font-size:13px;font-weight:700;letter-spacing:.08em;color:#083050">RCLINIC</p>
<h1 style="margin:0 0 16px;font-size:22px;color:#083050">Pedido de pagamento</h1>
${lines.map((l) => p(escapeHtml(l))).join("")}
<p style="margin:8px 0 18px"><a href="${escapeHtml(input.url)}" style="display:inline-block;background:#083050;color:#ffffff;text-decoration:none;font-weight:600;padding:12px 20px;border-radius:12px">Pagar ${escapeHtml(amount)}</a></p>
<p style="margin:22px 0 0;font-size:13px;line-height:1.5;color:#5b6b7a">${escapeHtml(tail)}</p>
</td></tr></table></td></tr></table></body></html>`;
  return { subject: `Pedido de pagamento — ${amount}`, text, html };
}
