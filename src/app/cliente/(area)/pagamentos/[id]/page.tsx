import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { simulatePortalPaymentAction } from "@/app/cliente/payment-actions";
import { PaymentStatus } from "@/components/payments/PaymentStatus";
import { isUuid } from "@/lib/agenda/booking";
import { paymentProviderFromEnv } from "@/lib/payments/providers";
import { parseOnlinePayment } from "@/lib/payments/rules";
import { getPortalSession } from "@/lib/portal/session";
import { createClient } from "@/lib/supabase/server";

export const metadata: Metadata = { title: "Pagamento" };
export const instant = false;

export default async function ClientPaymentPage({
  params,
}: PageProps<"/cliente/pagamentos/[id]">) {
  const session = await getPortalSession();
  if (session.state !== "ok") return null;
  const { id } = await params;
  if (!isUuid(id)) notFound();
  const supabase = await createClient();
  const { data } = await supabase.rpc("portal_online_payment", { p_id: id });
  const payment = parseOnlinePayment(data);
  if (!payment) notFound();
  return (
    <>
      <p>
        <Link
          href="/cliente/pagamentos"
          className="font-semibold text-[#083050] underline"
        >
          ‹ Pagamentos
        </Link>
      </p>
      <h1 className="text-2xl font-bold tracking-tight">Pagamento</h1>
      <PaymentStatus
        payment={payment}
        testMode={!paymentProviderFromEnv().live}
        simulate={simulatePortalPaymentAction.bind(null, payment.id)}
      />
    </>
  );
}
