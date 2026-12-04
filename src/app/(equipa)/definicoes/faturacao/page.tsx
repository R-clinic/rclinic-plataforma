import type { Metadata } from "next";
import {
  type InvoiceJobRow,
  InvoiceJobsList,
} from "@/components/billing/InvoiceJobsList";
import { InvoicingSettingsForm } from "@/components/billing/InvoicingSettingsForm";
import { getStaffSession } from "@/lib/auth/staff";
import { getMyPermissions } from "@/lib/auth/permissions";
import { loadMoloniOptions } from "@/lib/billing/invoicing";
import { formatCentsInput } from "@/lib/money";
import { createClient } from "@/lib/supabase/server";

export const metadata: Metadata = { title: "Faturação" };
export const instant = false;

export default async function InvoicingSettingsPage() {
  const session = await getStaffSession();
  if (session.state !== "ok") return null;
  const perms = await getMyPermissions();
  if (!perms.has("billing.manage"))
    return <p>Não tens permissão para mudar a faturação.</p>;

  const supabase = await createClient();
  const [{ data: s }, { data: jobs }] = await Promise.all([
    supabase.from("invoicing_settings").select("*").maybeSingle(),
    supabase
      .from("invoice_jobs")
      .select(
        "id, status, total_cents, nif, number, error, email_error, emailed_at, source, created_at, clients(full_name)",
      )
      .order("created_at", { ascending: false })
      .limit(30),
  ]);
  if (!s) return <p>Não foi possível ler as definições.</p>;
  const options = await loadMoloniOptions(s.company_id);
  const lists = options && !("error" in options) ? options : null;
  const methods = (s.payment_method_ids ?? {}) as Record<string, number>;
  const refs = (s.product_refs ?? {}) as Record<string, string>;
  const rows: InvoiceJobRow[] = (jobs ?? []).map((j) => ({
    ...j,
    client_name:
      (j.clients as unknown as { full_name: string } | null)?.full_name ?? "—",
  }));

  return (
    <section aria-labelledby="fat-title" className="flex flex-col gap-5">
      <h2 id="fat-title" className="text-xl font-semibold">
        Faturação no Moloni
      </h2>
      <p className="text-sm text-[#4a5b6b]">
        Com a faturação ligada, a fatura-recibo é emitida no Moloni a partir da
        Caixa (ou sozinha, ao registar o pagamento) e o número fica registado no
        pagamento. Todos os serviços são isentos de IVA pelo artigo 9.º do CIVA.
      </p>
      {options === null ? (
        <p
          data-testid="moloni-status"
          className="rounded-2xl bg-[#fbf3e2] px-4 py-3 text-sm text-[#5c3a00] shadow-[inset_0_0_0_1px_#f1e3c4]"
        >
          <strong>Modo de teste.</strong> Faltam as chaves do Moloni na Vercel
          (MOLONI_CLIENT_ID, MOLONI_CLIENT_SECRET, MOLONI_USERNAME,
          MOLONI_PASSWORD). Até lá podes experimentar: nada é emitido e os
          pagamentos continuam «Por faturar».
        </p>
      ) : "error" in options ? (
        <p
          data-testid="moloni-status"
          role="alert"
          className="rounded-2xl bg-[#fdecec] px-4 py-3 text-sm text-[#8a1c1c]"
        >
          Não foi possível ligar ao Moloni: {options.error}
        </p>
      ) : (
        <p
          data-testid="moloni-status"
          className="rounded-2xl bg-[#e8f4ee] px-4 py-3 text-sm text-[#1f5139]"
        >
          Ligado ao Moloni.
        </p>
      )}
      <InvoicingSettingsForm
        lists={lists}
        initial={{
          enabled: s.moloni_enabled,
          autoIssue: s.auto_issue,
          sendEmail: s.send_email,
          companyId: s.company_id ? String(s.company_id) : "",
          documentSetId: s.document_set_id ? String(s.document_set_id) : "",
          maturityDateId: s.maturity_date_id ? String(s.maturity_date_id) : "",
          exemptionReason: s.exemption_reason,
          methods: Object.fromEntries(
            Object.entries(methods).map(([k, v]) => [k, String(v)]),
          ),
          products: refs,
          finalConsumerMax: formatCentsInput(s.final_consumer_max_cents),
        }}
      />
      <h3 className="mt-2 text-lg font-semibold">Últimas emissões</h3>
      <InvoiceJobsList rows={rows} canEdit={perms.has("payments.manage")} />
    </section>
  );
}
