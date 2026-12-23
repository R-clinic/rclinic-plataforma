import type { Metadata } from "next";
import Link from "next/link";
import { startPortalPaymentAction } from "@/app/cliente/payment-actions";
import { PayablesPicker } from "@/components/payments/PayablesPicker";
import { formatEuros } from "@/lib/money";
import {
  loadPortalPayables,
  loadPortalPaymentHistory,
} from "@/lib/payments/queries";
import { invoiceText } from "@/lib/payments/history";
import { initialPicked, METHOD_NAME, STATUS_NAME } from "@/lib/payments/rules";
import { getPortalSession } from "@/lib/portal/session";
import { formatDate, formatDateKey } from "@/lib/time/format";

export const metadata: Metadata = { title: "Pagamentos" };
export const instant = false;

/**
 * Área de cliente: pagar online (mensalidade do Pilates, packs, consultas em dívida,
 * consultas marcadas e aulas avulsas). `?pagar=a:…` escolhe logo essas linhas.
 */
export default async function ClientPaymentsPage({
  searchParams,
}: PageProps<"/cliente/pagamentos">) {
  const session = await getPortalSession();
  if (session.state !== "ok") {
    return (
      <p>
        <Link href="/cliente" className="font-semibold underline">
          Voltar
        </Link>
      </p>
    );
  }
  const [data, history, sp] = await Promise.all([
    loadPortalPayables(),
    loadPortalPaymentHistory(),
    searchParams,
  ]);
  if (!data)
    return <p>Não foi possível abrir os pagamentos. Tente outra vez.</p>;

  return (
    <>
      <h1 className="text-2xl font-bold tracking-tight">Pagamentos</h1>
      {sp.fatura === "indisponivel" ? (
        <p
          role="alert"
          className="rounded-xl bg-[#fbf3e3] p-3 text-sm text-[#7a5310]"
        >
          Não foi possível abrir a fatura agora. Tente mais tarde ou peça uma
          cópia na receção.
        </p>
      ) : null}
      {!data.open ? (
        <p>
          Os pagamentos online ainda não estão disponíveis. Pode pagar na
          receção.
        </p>
      ) : data.lines.length === 0 ? (
        <p
          className="shadow-card rounded-[22px] bg-white p-5"
          data-testid="nothing-to-pay"
        >
          Não tem nada por pagar. Obrigado!
        </p>
      ) : (
        <PayablesPicker
          lines={data.lines}
          methods={data.methods}
          start={startPortalPaymentAction}
          hrefBase="/cliente/pagamentos/"
          initialKeys={initialPicked(data.lines, sp.pagar)}
        />
      )}
      {data.payments.length > 0 ? (
        <section
          aria-label="Pagamentos online"
          className="shadow-card flex flex-col gap-1 rounded-[22px] bg-white p-4 sm:p-5"
        >
          <h2 className="font-bold">Pagamentos online</h2>
          <ul className="flex flex-col">
            {data.payments.map((p) => (
              <li
                key={p.id}
                className="border-t border-[#f1eee8] first:border-0"
              >
                <Link
                  href={`/cliente/pagamentos/${p.id}`}
                  className="flex min-h-12 items-center justify-between gap-3 py-2"
                >
                  <span className="flex flex-col">
                    <span>{formatEuros(p.amountCents)}</span>
                    <span className="text-sm text-[#5b6b7a]">
                      {METHOD_NAME[p.method]} · {formatDate(p.createdAt)}
                    </span>
                  </span>
                  <span
                    className={`rounded-full px-3 py-1 text-sm font-semibold ${p.status === "paid" ? "bg-[#e4f1ea] text-[#1f6b45]" : "bg-[#fbf3e3] text-[#7a5310]"}`}
                  >
                    {STATUS_NAME[p.status]}
                  </span>
                </Link>
              </li>
            ))}
          </ul>
        </section>
      ) : null}
      <section
        aria-labelledby="history-title"
        data-testid="payment-history"
        className="shadow-card flex flex-col gap-1 rounded-[22px] bg-white p-4 sm:p-5"
      >
        <h2 id="history-title" className="font-bold">
          Pagamentos feitos
        </h2>
        {history.length === 0 ? (
          <p className="text-sm text-[#5b6b7a]">
            Ainda não há pagamentos registados.
          </p>
        ) : (
          <>
            <p className="text-sm text-[#5b6b7a]">
              Na clínica e online. As faturas-recibo emitidas pela clínica podem
              ser descarregadas aqui.
            </p>
            <ul className="flex flex-col">
              {history.map((p) => (
                <li
                  key={p.id}
                  data-testid="history-row"
                  className="flex flex-col gap-1 border-t border-[#f1eee8] py-3 first:border-0 sm:flex-row sm:items-center sm:justify-between sm:gap-4"
                >
                  <span className="flex min-w-0 flex-col">
                    <span className="font-semibold">{p.what}</span>
                    <span className="text-sm text-[#5b6b7a]">
                      {formatDateKey(p.paidOn)} · {p.method} ·{" "}
                      {formatEuros(p.amountCents)}
                    </span>
                    <span className="text-sm text-[#5b6b7a]">
                      {invoiceText(p.invoice)}
                    </span>
                  </span>
                  {p.invoice.state === "pdf" ? (
                    <a
                      href={p.invoice.href}
                      target="_blank"
                      rel="noopener"
                      data-testid="history-invoice"
                      className="flex h-11 shrink-0 items-center justify-center rounded-xl bg-[#f1f4f8] px-4 text-sm font-semibold text-[#083050]"
                    >
                      Descarregar fatura (PDF)
                    </a>
                  ) : null}
                </li>
              ))}
            </ul>
          </>
        )}
      </section>
    </>
  );
}
