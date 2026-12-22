"use client";

import Link from "next/link";
import { useState, useTransition } from "react";
import {
  confirmStandby,
  setAppointmentStatus,
} from "@/app/(equipa)/agenda/actions";
import { isStandby } from "@/lib/agenda/standby";
import {
  STATUS_LABELS,
  type AgendaAppointment,
  type AppointmentStatus,
} from "@/lib/agenda/types";
import { minutesToTime } from "@/lib/time/lisbon";
import { menuItemClass, useFloatingMenu } from "./useFloatingMenu";

const QUICK_STATUSES: AppointmentStatus[] = ["arrived", "completed", "no_show"];
const WIDTH = 240;

/**
 * Menu rápido ao carregar numa marcação (como no Zappy): mudar o estado,
 * abrir a Caixa (pagar e faturar), a ficha clínica ou a do cliente, copiar/cortar e
 * cancelar sem abrir a janela toda.
 */
export function AppointmentQuickMenu({
  appt,
  anchor,
  canManage,
  canViewClient,
  canViewClinical,
  canPay,
  onOpen,
  onCheckout,
  onCancel,
  onCopy,
  onCut,
  onClose,
  onChanged,
}: {
  appt: AgendaAppointment;
  /** Onde está a marcação no ecrã (o menu abre-se junto dela). */
  anchor: DOMRect;
  canManage: boolean;
  canViewClient: boolean;
  /** Tem acesso à ficha clínica (`clinical.access`; quem pode ver/escrever decide a BD). */
  canViewClinical: boolean;
  /** Pode registar pagamentos (`payments.manage`): mostra «Caixa». */
  canPay: boolean;
  onOpen: () => void;
  /** Abre a Caixa (venda rápida) com esta marcação já lá, para pagar e faturar. */
  onCheckout: () => void;
  /** Abre a janela da marcação já na confirmação do cancelamento. */
  onCancel: () => void;
  onCopy: () => void;
  onCut: () => void;
  onClose: () => void;
  onChanged: () => void;
}) {
  const { ref, style, onKeyDown } = useFloatingMenu(anchor, WIDTH, onClose);
  const [error, setError] = useState<string | null>(null);
  const [pending, start] = useTransition();
  const cancelled =
    appt.status === "cancelled_on_time" || appt.status === "cancelled_late";

  // Confirmar o stand-by: o cliente recebe o email da marcação (como numa marcação nova).
  function confirmNow() {
    setError(null);
    start(async () => {
      const r = await confirmStandby(appt.id, true);
      if (!r.ok) setError(r.message);
      else {
        onChanged();
        onClose();
      }
    });
  }

  function changeStatus(status: AppointmentStatus) {
    setError(null);
    start(async () => {
      const r = await setAppointmentStatus(appt.id, status);
      if (!r.ok) setError(r.message);
      else {
        onChanged();
        onClose();
      }
    });
  }

  const item = menuItemClass;

  return (
    <div
      ref={ref}
      role="menu"
      aria-label={`Marcação de ${appt.clientName}`}
      onKeyDown={onKeyDown}
      className="glass-menu fixed z-[60] flex flex-col rounded-2xl p-1.5"
      style={style}
    >
      <p className="truncate px-3 pt-1.5 pb-1 text-xs text-[#5b6b7a]">
        {minutesToTime(appt.startMin)} · {appt.clientName}
      </p>
      <button type="button" role="menuitem" className={item} onClick={onOpen}>
        Abrir marcação
      </button>
      {canManage && isStandby(appt) ? (
        <>
          <hr className="my-1 border-[#ece9e2]" />
          <button
            type="button"
            role="menuitem"
            data-testid="quick-standby-confirm"
            className={`${item} font-semibold text-[#083050]`}
            disabled={pending}
            onClick={confirmNow}
          >
            Confirmar (sai do stand-by)
          </button>
        </>
      ) : null}
      {canManage && !cancelled ? (
        <>
          <hr className="my-1 border-[#ece9e2]" />
          {QUICK_STATUSES.map((s) => (
            <button
              key={s}
              type="button"
              role="menuitem"
              className={item}
              disabled={pending || appt.status === s}
              onClick={() => changeStatus(s)}
            >
              <span aria-hidden="true" className="w-4 text-center">
                {appt.status === s ? "●" : ""}
              </span>
              {STATUS_LABELS[s]}
            </button>
          ))}
        </>
      ) : null}
      {canPay && !cancelled ? (
        <>
          <hr className="my-1 border-[#ece9e2]" />
          <button
            type="button"
            role="menuitem"
            data-testid="quick-checkout"
            className={`${item} font-semibold text-[#083050]`}
            onClick={onCheckout}
          >
            Caixa
          </button>
        </>
      ) : null}
      {canViewClinical || canViewClient ? (
        <hr className="my-1 border-[#ece9e2]" />
      ) : null}
      {canViewClinical ? (
        <Link
          href={`/clientes/${appt.clientId}/clinica?marcacao=${appt.id}`}
          role="menuitem"
          className={`${item} no-underline`}
        >
          Ficha clínica
        </Link>
      ) : null}
      {canViewClient ? (
        <Link
          href={`/clientes/${appt.clientId}`}
          role="menuitem"
          className={`${item} no-underline`}
        >
          Ver ficha do cliente
        </Link>
      ) : null}
      {canManage ? (
        <>
          <hr className="my-1 border-[#ece9e2]" />
          <button
            type="button"
            role="menuitem"
            className={item}
            onClick={onCopy}
          >
            Copiar
          </button>
          {!cancelled ? (
            <button
              type="button"
              role="menuitem"
              className={item}
              onClick={onCut}
            >
              Cortar
            </button>
          ) : null}
          {!cancelled ? (
            <button
              type="button"
              role="menuitem"
              className={`${item} text-[#a3261b]`}
              onClick={onCancel}
            >
              Cancelar marcação…
            </button>
          ) : null}
        </>
      ) : null}
      {error ? (
        <p role="alert" className="px-3 py-1.5 text-xs text-[#a3261b]">
          {error}
        </p>
      ) : null}
    </div>
  );
}
