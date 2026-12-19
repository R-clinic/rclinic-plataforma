import { connection, NextResponse } from "next/server";
import { confirmOnlinePayment } from "@/lib/payments/flow";
import { paymentProviderFromEnv } from "@/lib/payments/providers";

/**
 * Aviso da empresa de pagamentos («o dinheiro entrou»). Cada empresa assina o aviso à
 * sua maneira: quem o lê e confirma é o `PaymentProvider` escolhido. Sem empresa ligada
 * (modo de teste) não aceita nada. Só responde ok/erro, nunca dados.
 */
async function run(request: Request) {
  await connection();
  const provider = paymentProviderFromEnv();
  if (!provider.live) return NextResponse.json({ ok: false }, { status: 404 });
  const cb = await provider.parseCallback(request).catch(() => null);
  if (!cb) return NextResponse.json({ ok: false }, { status: 401 });
  if (!cb.paid) return NextResponse.json({ ok: true });
  const r = await confirmOnlinePayment(cb.paymentId, cb.providerRef);
  return NextResponse.json(
    { ok: r.ok },
    { status: r.ok ? 200 : 500, headers: { "Cache-Control": "no-store" } },
  );
}

export const GET = run;
export const POST = run;
