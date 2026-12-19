import type { Metadata } from "next";
import { connection } from "next/server";
import {
  simulateRequestPaymentAction,
  startRequestPaymentAction,
} from "@/app/pagar/actions";
import { PayablesPicker } from "@/components/payments/PayablesPicker";
import { PaymentStatus } from "@/components/payments/PaymentStatus";
import { isUuid } from "@/lib/agenda/booking";
import { formatEuros } from "@/lib/money";
import { paymentProviderFromEnv } from "@/lib/payments/providers";
import { parseOnlinePayment } from "@/lib/payments/rules";
import { createPublicClient } from "@/lib/supabase/public";
import { formatDateTime } from "@/lib/time/format";

export const instant = false;

export const metadata: Metadata = {
  title: "Pagamento",
  robots: { index: false, follow: false },
};

/**
 * Pedido de pagamento enviado pela receção. Abre sem entrar, por isso só mostra o
 * valor e a validade (nunca o nome nem o que se paga).
 */
export default async function RequestPaymentPage({
  params,
  searchParams,
}: PageProps<"/pagar/[codigo]">) {
  await connection();
  const { codigo } = await params;
  const sp = await searchParams;
  const valid = /^[0-9a-f]{36}$/.test(codigo);
  const db = createPublicClient();
  const { data } = valid
    ? await db.rpc("payment_request_view", { p_code: codigo })
    : { data: null };
  const view = (data ?? null) as {
    amount_cents: number;
    status: "open" | "paid" | "cancelled" | "expired";
    expires_at: string;
    enabled: boolean;
    methods: { mbway: boolean; mb_reference: boolean };
    pending: unknown;
  } | null;

  const pid = typeof sp.p === "string" && isUuid(sp.p) ? sp.p : null;
  const shown = pid
    ? parseOnlinePayment(
        (await db.rpc("payment_request_payment", { p_code: codigo, p_id: pid }))
          .data,
      )
    : parseOnlinePayment(view?.pending);
  const testMode = !paymentProviderFromEnv().live;

  return (
    <main className="mx-auto flex w-full max-w-xl flex-1 flex-col gap-5 px-4 py-8">
      {/* eslint-disable-next-line @next/next/no-img-element -- SVG estático */}
      <img
        src="/brand/logo-horizontal.svg"
        alt="Rclinic"
        width={378}
        height={142}
        className="h-9 w-auto self-start"
      />
      <h1 className="text-2xl font-bold tracking-tight">Pagamento à Rclinic</h1>
      {!view ? (
        <p>Este link não é válido. Fale com a receção da Rclinic.</p>
      ) : shown ? (
        <PaymentStatus
          payment={shown}
          testMode={testMode}
          simulate={simulateRequestPaymentAction.bind(null, codigo, shown.id)}
        />
      ) : view.status === "paid" ? (
        <p
          className="shadow-card rounded-[22px] bg-white p-5"
          data-testid="request-paid"
        >
          Este pagamento já está feito. Obrigado!
        </p>
      ) : view.status !== "open" || !view.enabled ? (
        <p className="shadow-card rounded-[22px] bg-white p-5">
          Este pedido de pagamento já não está válido. Fale com a receção da
          Rclinic.
        </p>
      ) : (
        <>
          <p>
            Valor a pagar: <strong>{formatEuros(view.amount_cents)}</strong>.
            Pode pagar até {formatDateTime(view.expires_at)}. O detalhe está na
            fatura-recibo que recebe depois de pagar.
          </p>
          <PayablesPicker
            lines={[]}
            methods={view.methods}
            start={startRequestPaymentAction.bind(null, codigo)}
            hrefBase={`/pagar/${codigo}?p=`}
            fixed={{ amountCents: view.amount_cents }}
          />
        </>
      )}
    </main>
  );
}
