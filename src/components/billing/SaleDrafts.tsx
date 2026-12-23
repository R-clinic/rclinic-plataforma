"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import type { OpenDraft } from "@/app/(equipa)/caixa/actions";
import { formatEuros } from "@/lib/money";
import { formatShortDateTime } from "@/lib/time/format";
import { SaleDialog } from "./SaleDialog";

/** «Vendas a meio» na Caixa: vendas guardadas para acabar mais tarde. */
export function SaleDrafts({ drafts }: { drafts: OpenDraft[] }) {
  const router = useRouter();
  const [open, setOpen] = useState<OpenDraft | null>(null);
  if (!drafts.length) return null;
  return (
    <section
      aria-label="Vendas a meio"
      className="shadow-card rounded-[22px] bg-white px-5 py-4"
      data-testid="sale-drafts"
    >
      <h2 className="mb-2 text-base font-bold">
        Vendas a meio{" "}
        <span className="text-sm font-semibold text-[#5b6b7a]">
          ({drafts.length})
        </span>
      </h2>
      <ul className="divide-y divide-[#f1eee8]">
        {drafts.map((d) => (
          <li
            key={d.id}
            className="flex flex-wrap items-center gap-x-3 gap-y-1 py-2 text-sm"
            data-testid="sale-draft-row"
          >
            <span className="min-w-0 flex-1 font-semibold">
              {d.client_name}
            </span>
            <span className="font-bold tabular-nums">
              {formatEuros(d.total_cents)}
            </span>
            <span className="text-[#5b6b7a]">
              {formatShortDateTime(new Date(d.updated_at))}
              {d.updated_by_name ? ` · ${d.updated_by_name}` : ""}
            </span>
            <button
              type="button"
              onClick={() => setOpen(d)}
              className="h-9 rounded-[10px] bg-[#f1f4f8] px-3 text-[13px] font-bold text-[#083050]"
            >
              Continuar
            </button>
          </li>
        ))}
      </ul>
      {open ? (
        <SaleDialog
          client={{ id: open.client_id, name: open.client_name }}
          resumeDraft
          onClose={() => {
            setOpen(null);
            router.refresh();
          }}
          onDone={() => router.refresh()}
        />
      ) : null}
    </section>
  );
}
