"use client";

import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import { formatEuros } from "@/lib/money";
import {
  MONTH_STATUS_LABEL,
  payableMonths,
  type MonthCell,
  type MonthsRow,
} from "@/lib/pilates/months";
import { formatDateKey } from "@/lib/time/format";
import { formatShortMonth } from "@/lib/time/lisbon";
import { PayMonthsForm } from "./PayMonthsForm";

const CHIP: Record<MonthCell["status"], string> = {
  paid: "bg-[#e8f4ee] text-[#1f5139]",
  due: "bg-[#fdecec] text-[#8a1c1c]",
  upcoming: "bg-[#f1f4f8] text-[#4a5b6b]",
};

function Cell({ c }: { c: MonthCell | undefined }) {
  if (!c)
    return (
      <span className="text-[#5b6b7a]" aria-label="Sem mensalidade">
        —
      </span>
    );
  const title =
    c.status === "paid"
      ? `Pago ${formatEuros(c.paidCents ?? 0)}`
      : `${formatEuros(c.priceCents)} · limite ${formatDateKey(c.dueOn)}`;
  return (
    <span
      title={`${c.productName} · ${title}`}
      className={`inline-flex flex-col items-center rounded-lg px-2 py-0.5 text-xs font-semibold ${CHIP[c.status]}`}
    >
      {MONTH_STATUS_LABEL[c.status]}
      <span className="font-normal">
        {formatEuros(c.status === "paid" ? (c.paidCents ?? 0) : c.priceCents)}
      </span>
    </span>
  );
}

/** Grelha cliente × mês das mensalidades, com "Pagar" para vários meses de uma vez. */
export function PilatesMonthsGrid({
  rows,
  months,
  today,
}: {
  rows: MonthsRow[];
  months: string[];
  today: string;
}) {
  const [open, setOpen] = useState<string | null>(null);
  const formRef = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (open) formRef.current?.scrollIntoView({ block: "nearest" });
  }, [open]);
  if (rows.length === 0)
    return <p className="text-muted">Sem mensalidades nestes meses.</p>;
  const openRow = rows.find((r) => r.clientId === open);
  const openPay = openRow ? payableMonths(openRow) : null;
  return (
    <div className="flex flex-col gap-3">
      {openRow && openPay && (
        <div ref={formRef} className="flex flex-col gap-1">
          <h3 className="font-semibold">Pagar meses — {openRow.clientName}</h3>
          <PayMonthsForm
            key={openRow.clientId}
            clientId={openRow.clientId}
            clientName={openRow.clientName}
            options={openPay.options}
            preselected={openPay.preselected}
            today={today}
            onClose={() => setOpen(null)}
          />
        </div>
      )}
      <div className="shadow-card overflow-x-auto rounded-[22px] bg-white">
        <table className="w-full min-w-[640px] text-sm">
          <caption className="sr-only">Mensalidades por mês</caption>
          <thead>
            <tr className="border-b border-[#ece9e2] text-left">
              <th
                scope="col"
                className="sticky left-0 z-10 bg-white px-3 py-2.5 font-semibold"
              >
                Cliente
              </th>
              {months.map((m) => (
                <th
                  key={m}
                  scope="col"
                  className={`px-2 py-2.5 text-center font-semibold ${m.slice(0, 7) === today.slice(0, 7) ? "text-[#083050] underline decoration-[#c89d56] decoration-2 underline-offset-4" : ""}`}
                >
                  {formatShortMonth(m)}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {rows.map((r) => {
              const canPay = payableMonths(r).options.length > 0;
              return (
                <tr key={r.clientId} className="border-b border-[#f1efe9]">
                  <th
                    scope="row"
                    className="sticky left-0 z-10 bg-white px-3 py-2 text-left font-normal"
                  >
                    <span className="flex flex-col items-start gap-1">
                      <Link
                        href={`/clientes/${r.clientId}`}
                        className="max-w-[9rem] truncate font-semibold text-[#0b1f33] sm:max-w-none"
                      >
                        {r.clientName}
                      </Link>
                      {canPay && (
                        <button
                          type="button"
                          aria-expanded={open === r.clientId}
                          aria-label={`Pagar meses de ${r.clientName}`}
                          className="h-8 rounded-[10px] bg-[#f1f4f8] px-3 text-xs font-semibold text-[#083050]"
                          onClick={() =>
                            setOpen((o) =>
                              o === r.clientId ? null : r.clientId,
                            )
                          }
                        >
                          Pagar
                        </button>
                      )}
                    </span>
                  </th>
                  {months.map((m) => (
                    <td key={m} className="px-2 py-2 text-center">
                      <Cell c={r.cells[m]} />
                    </td>
                  ))}
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
    </div>
  );
}
