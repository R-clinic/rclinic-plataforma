import type { Metadata } from "next";
import { OnlineSettingsFormView } from "@/components/payments/OnlineSettingsForm";
import { getMyPermissions } from "@/lib/auth/permissions";
import { getStaffSession } from "@/lib/auth/staff";
import { paymentProviderFromEnv } from "@/lib/payments/providers";
import { createClient } from "@/lib/supabase/server";

export const metadata: Metadata = { title: "Pagamentos online" };
export const instant = false;

export default async function OnlinePaymentsSettingsPage() {
  const session = await getStaffSession();
  if (session.state !== "ok") return null;
  const perms = await getMyPermissions();
  if (!perms.has("billing.manage"))
    return <p>Não tens permissão para mudar os pagamentos online.</p>;
  const supabase = await createClient();
  const { data: s } = await supabase
    .from("online_payment_settings")
    .select("*")
    .maybeSingle();
  if (!s) return <p>Não foi possível ler as definições.</p>;
  const provider = paymentProviderFromEnv();

  return (
    <section aria-labelledby="online-title" className="flex flex-col gap-5">
      <h2 id="online-title" className="text-xl font-semibold">
        Pagamentos online
      </h2>
      <p className="text-sm text-[#4a5b6b]">
        Os clientes pagam por MB WAY ou referência Multibanco. Quando o dinheiro
        entra, o recebimento aparece sozinho na Caixa como «Online» e, com o
        Moloni ligado, sai a fatura-recibo (com o NIF da ficha, por email). Cada
        opção tem o seu interruptor; continuam a poder pagar na receção.
      </p>
      {provider.live ? (
        <p
          data-testid="payments-provider"
          className="rounded-2xl bg-[#e8f4ee] px-4 py-3 text-sm text-[#1f5139]"
        >
          Ligado a {provider.name}.
        </p>
      ) : (
        <p
          data-testid="payments-provider"
          className="rounded-2xl bg-[#fbf3e2] px-4 py-3 text-sm text-[#5c3a00] shadow-[inset_0_0_0_1px_#f1e3c4]"
        >
          <strong>Modo de teste.</strong> Ainda não há empresa de pagamentos
          (ifthenpay, Eupago ou easypay). Podes experimentar: nada é cobrado e o
          pagamento confirma-se com o botão «Simular pagamento recebido».
        </p>
      )}
      <OnlineSettingsFormView
        initial={{
          allow_pilates: s.allow_pilates,
          allow_packs: s.allow_packs,
          allow_debts: s.allow_debts,
          allow_requests: s.allow_requests,
          allow_upcoming: s.allow_upcoming,
          allow_classes: s.allow_classes,
          allow_booking: s.allow_booking,
          method_mbway: s.method_mbway,
          method_reference: s.method_reference,
          reference_days: String(s.reference_days),
          request_days: String(s.request_days),
          booking_hold_minutes: String(s.booking_hold_minutes),
        }}
      />
    </section>
  );
}
