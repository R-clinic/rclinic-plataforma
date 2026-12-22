"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";
import { setAppointmentStatus } from "@/app/(equipa)/agenda/actions";
import { SaleDialog } from "@/components/billing/SaleDialog";
import type { AppointmentStatus } from "@/lib/agenda/types";

/**
 * Botões de cada pessoa no ecrã «Hoje»: marcar que chegou, abrir a Caixa com a
 * consulta já lá e abrir a marcação na agenda. Quem decide é a BD (RLS).
 */
export function TodayRowActions({
  appointmentId,
  clientId,
  clientName,
  status,
  canArrive,
  canSell,
  canCreateClient,
}: {
  appointmentId: string;
  clientId: string | null;
  clientName: string;
  status: AppointmentStatus;
  /** Só no próprio dia (não em «Amanhã»). */
  canArrive: boolean;
  canSell: boolean;
  canCreateClient: boolean;
}) {
  const router = useRouter();
  const [pending, start] = useTransition();
  const [selling, setSelling] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const waiting = status === "pending" || status === "confirmed";
  const cancelled =
    status === "cancelled_on_time" || status === "cancelled_late";
  const btn =
    "flex h-8 items-center rounded-[10px] px-3 text-[13px] font-semibold disabled:opacity-50";

  return (
    <div className="flex flex-wrap items-center gap-1.5 sm:justify-end">
      {canArrive && waiting ? (
        <button
          type="button"
          data-testid="today-arrived"
          disabled={pending}
          onClick={() =>
            start(async () => {
              setError(null);
              const r = await setAppointmentStatus(appointmentId, "arrived");
              if (!r.ok) setError(r.message);
              else router.refresh();
            })
          }
          className={`${btn} bg-[#083050] text-white hover:bg-[#0b3d66]`}
        >
          Chegou
        </button>
      ) : null}
      {canSell && clientId && !cancelled ? (
        <button
          type="button"
          data-testid="today-sale"
          onClick={() => setSelling(true)}
          className={`${btn} bg-[#f1f4f8] text-[#083050] hover:bg-[#e6ecf3]`}
        >
          Caixa
        </button>
      ) : null}
      <Link
        href={`/agenda?marcacao=${appointmentId}`}
        data-testid="today-open"
        className={`${btn} bg-[#f1f4f8] text-[#083050] hover:bg-[#e6ecf3]`}
      >
        Abrir
      </Link>
      {error ? (
        <p role="alert" className="w-full text-xs text-[#b42318]">
          {error}
        </p>
      ) : null}
      {selling && clientId ? (
        <SaleDialog
          client={{ id: clientId, name: clientName }}
          appointmentId={appointmentId}
          canCreateClient={canCreateClient}
          onClose={() => setSelling(false)}
          onDone={() => router.refresh()}
        />
      ) : null}
    </div>
  );
}
