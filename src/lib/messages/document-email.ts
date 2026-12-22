import { escapeHtml } from "@/lib/messages/text";

/**
 * Email que leva uma declaração em PDF (escolha do Rodrigo, 2026-12-22). O assunto,
 * o texto e o nome do anexo **não dizem que documento é** nem nada de saúde
 * (dúvida 36): quem vir a caixa de correio só sabe que veio um documento da Rclinic.
 */
export function documentEmail(input: {
  firstName: string | null;
  day: string;
}) {
  const name = (input.firstName ?? "").trim();
  const lines = [
    name ? `Olá ${name},` : "Olá,",
    "Segue em anexo o documento que pediu à Rclinic.",
    "Pode abri-lo, guardá-lo ou imprimi-lo. Se não foi pedido por si, ignore este email e avise-nos.",
  ];
  const text = [...lines, "Obrigado,\nRclinic"].join("\n\n");
  const p = (s: string) =>
    `<p style="margin:0 0 14px;font-size:16px;line-height:1.5;color:#0b1f33">${s}</p>`;
  const html = `<!doctype html><html lang="pt-PT"><body style="margin:0;background:#f4f3ef;font-family:-apple-system,'Segoe UI',Roboto,Arial,sans-serif">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="background:#f4f3ef;padding:24px 12px"><tr><td align="center">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="max-width:520px;background:#ffffff;border-radius:18px;padding:28px">
<tr><td style="border-top:3px solid #c89d56;padding-top:18px">
<p style="margin:0 0 6px;font-size:13px;font-weight:700;letter-spacing:.08em;color:#083050">RCLINIC</p>
<h1 style="margin:0 0 16px;font-size:22px;color:#083050">O seu documento</h1>
${lines.map((l) => p(escapeHtml(l))).join("")}
${p("Obrigado,<br>Rclinic")}
</td></tr></table></td></tr></table></body></html>`;
  return {
    subject: "Documento da Rclinic",
    text,
    html,
    attachmentName: `Rclinic-documento-${input.day}.pdf`,
  };
}
