"use client";

import { formatPhone } from "@/lib/phone";
import { formatShortDateTime } from "@/lib/time/format";
import Link from "next/link";
import { useEffect, useId, useRef, useState, useTransition } from "react";
import {
  appointmentDocumentAccess,
  cancelSeriesFrom,
  saveInternalNote,
  setAppointmentDiscount,
  confirmStandby,
  setAppointmentStatus,
} from "@/app/(equipa)/agenda/actions";
import {
  type AgendaAppointment,
  type AgendaResource,
  type AgendaStaff,
  type AppointmentStatus,
  STATUS_LABELS,
} from "@/lib/agenda/types";
import { AppointmentPayment } from "@/components/billing/AppointmentPayment";
import { NoShowContactBox } from "./NoShowContactBox";
import { SaleDialog } from "@/components/billing/SaleDialog";
import { formatEuros } from "@/lib/money";
import { clientConfirmedText } from "@/lib/agenda/reminder";
import { isStandby, standbyText, statusLabel } from "@/lib/agenda/standby";
import {
  documentBlockText,
  type AppointmentDocument,
  type DocumentRoute,
} from "@/lib/clinical/document-access";
import { discountValueLabel, type Discount } from "@/lib/settings/discounts";
import { formatLongDate, minutesToTime } from "@/lib/time/lisbon";

const STATUS_ORDER: AppointmentStatus[] = [
  "pending",
  "confirmed",
  "arrived",
  "completed",
  "no_show",
];

export function AppointmentDialog({
  appt,
  staff,
  resource,
  canManage,
  canViewClient,
  canViewClinical = false,
  canPay = false,
  discounts,
  onClose,
  onChanged,
  onReschedule,
  onCopy,
  onCut,
  freedSlotWaiting = 0,
  onFillSlot,
  startCancel = false,
}: {
  appt: AgendaAppointment;
  staff?: AgendaStaff;
  resource?: AgendaResource;
  canManage: boolean;
  canViewClient: boolean;
  /** Tem acesso às fichas clínicas (a BD decide quem acompanha o utente). */
  canViewClinical?: boolean;
  /** Regista pagamentos (permissão payments.manage). */
  canPay?: boolean;
  /** Descontos que se podem usar nesta marcação (dia e especialidade). */
  discounts: Discount[];
  onClose: () => void;
  onChanged: () => void;
  onReschedule: () => void;
  /** Copiar: colar noutra hora cria outra marcação igual. */
  onCopy: () => void;
  /** Cortar: colar noutra hora muda esta marcação. */
  onCut: () => void;
  /** Cancelada e ainda por acontecer: quantas pessoas da lista de espera podem vir. */
  freedSlotWaiting?: number;
  onFillSlot?: () => void;
  /** Aberta pelo menu rápido em "Cancelar marcação…": já com a confirmação à vista. */
  startCancel?: boolean;
}) {
  const [error, setError] = useState<string | null>(null);
  const [saved, setSaved] = useState<string | null>(null);
  const [note, setNote] = useState(appt.internalNote ?? "");
  const [confirmCancel, setConfirmCancel] = useState(Boolean(startCancel));
  const [notifyCancel, setNotifyCancel] = useState(true);
  const [notifyConfirm, setNotifyConfirm] = useState(true);
  const [docsOpen, setDocsOpen] = useState(false);
  const docsId = useId();
  const [selling, setSelling] = useState(false);
  const [paidTick, setPaidTick] = useState(0);
  const [pending, startTransition] = useTransition();
  // Inaptidão / pedido de sessões: para onde leva cada botão (a BD confirma ao emitir).
  const [docAccess, setDocAccess] = useState<Record<
    AppointmentDocument,
    DocumentRoute
  > | null>(null);
  const closeRef = useRef<HTMLButtonElement>(null);
  const cancelRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    // Com a Caixa aberta por cima, o Escape fecha só a Caixa.
    if (selling) return;
    closeRef.current?.focus();
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && onClose();
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [onClose, selling]);

  // Vinda do menu rápido ("Cancelar marcação…"): a confirmação fica à vista e com o foco.
  useEffect(() => {
    if (!startCancel) return;
    cancelRef.current?.scrollIntoView({ block: "center" });
    // Foco no "Não": um Enter sem querer não cancela nada.
    const buttons = cancelRef.current?.querySelectorAll("button");
    buttons?.[buttons.length - 1]?.focus();
  }, [startCancel]);

  useEffect(() => {
    let live = true;
    appointmentDocumentAccess(appt.id)
      .then((r) => live && setDocAccess(r))
      .catch(() => live && setDocAccess(null));
    return () => {
      live = false;
    };
  }, [appt.id]);

  const cancelled =
    appt.status === "cancelled_on_time" || appt.status === "cancelled_late";

  function confirmNow() {
    setError(null);
    setSaved(null);
    startTransition(async () => {
      const r = await confirmStandby(appt.id, notifyConfirm);
      if (!r.ok) setError(r.message);
      else {
        setSaved("Confirmada: saiu do stand-by");
        onChanged();
      }
    });
  }

  function changeStatus(status: AppointmentStatus, notify = false) {
    setError(null);
    setSaved(null);
    startTransition(async () => {
      const r = await setAppointmentStatus(appt.id, status, notify);
      if (!r.ok) setError(r.message);
      else {
        setSaved(`Estado: ${STATUS_LABELS[status]}`);
        setConfirmCancel(false);
        onChanged();
      }
    });
  }

  function cancelRest() {
    setError(null);
    setSaved(null);
    startTransition(async () => {
      const r = await cancelSeriesFrom(appt.id, notifyCancel);
      if (!r.ok) setError(r.message);
      else {
        setSaved(`Canceladas ${r.count ?? 0} marcações desta série.`);
        setConfirmCancel(false);
        onChanged();
      }
    });
  }

  function changeDiscount(id: string) {
    setError(null);
    setSaved(null);
    startTransition(async () => {
      const r = await setAppointmentDiscount(appt.id, id || null);
      if (!r.ok) setError(r.message);
      else {
        setSaved(id ? "Desconto aplicado." : "Desconto retirado.");
        onChanged();
      }
    });
  }

  function saveNote() {
    setError(null);
    setSaved(null);
    startTransition(async () => {
      const r = await saveInternalNote(appt.id, note);
      if (!r.ok) setError(r.message);
      else {
        setSaved("Nota guardada.");
        onChanged();
      }
    });
  }

  const attended = appt.status === "arrived" || appt.status === "completed";
  const price =
    appt.priceCents != null
      ? formatEuros(appt.priceCents - appt.discountCents)
      : null;

  return (
    <div
      className="glass-scrim fixed inset-0 z-50 flex items-start justify-center overflow-y-auto px-4 py-10"
      onMouseDown={(e) => e.target === e.currentTarget && onClose()}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="appt-title"
        className="w-full max-w-3xl overflow-hidden rounded-2xl bg-white shadow-2xl"
      >
        <div className="flex items-start gap-4 border-b border-[#ece9e2] px-6 py-5">
          <span
            aria-hidden="true"
            className="h-12 w-3 flex-none rounded-md"
            style={{ background: staff?.color ?? "#4a5b6b" }}
          />
          <div className="min-w-0 flex-1">
            <p className="text-muted text-sm">
              {formatLongDate(appt.dateKey)} · {minutesToTime(appt.startMin)}–
              {minutesToTime(appt.endMin)}
            </p>
            <h2 id="appt-title" className="mt-0.5 text-2xl font-semibold">
              {appt.clientName}
            </h2>
            <p className="text-muted mt-1 text-xs">
              Criada a {formatShortDateTime(new Date(appt.createdAt))}
              {appt.updatedAt !== appt.createdAt
                ? ` · alterada a ${formatShortDateTime(new Date(appt.updatedAt))}`
                : ""}
              {appt.source !== "staff" ? " · marcada online" : ""}
              {appt.allowOverlap ? " · em sobreposição" : ""}
            </p>
            {canViewClinical || canViewClient ? (
              <div className="mt-3 flex flex-wrap items-center gap-2">
                {canViewClinical ? (
                  <Link
                    href={`/clientes/${appt.clientId}/clinica?marcacao=${appt.id}`}
                    data-testid="appt-clinical-link"
                    className="inline-flex min-h-11 items-center gap-2 rounded-xl bg-[#083050] px-4 text-sm font-semibold text-white no-underline hover:bg-[#0b3d66]"
                  >
                    <svg
                      aria-hidden="true"
                      width="18"
                      height="18"
                      viewBox="0 0 24 24"
                      fill="none"
                      stroke="currentColor"
                      strokeWidth="2"
                      strokeLinecap="round"
                      strokeLinejoin="round"
                    >
                      <rect x="5" y="3" width="14" height="18" rx="2" />
                      <path d="M9 3.5h6M12 9v6M9 12h6" />
                    </svg>
                    Ficha clínica
                  </Link>
                ) : null}
                {canViewClient ? (
                  <Link
                    href={`/clientes/${appt.clientId}`}
                    className="inline-flex min-h-11 items-center rounded-xl bg-[#f1f4f8] px-4 text-sm font-semibold text-[#083050] no-underline"
                  >
                    Abrir ficha do cliente
                  </Link>
                ) : null}
              </div>
            ) : null}
            {canViewClient || canViewClinical || docAccess ? (
              <button
                type="button"
                aria-expanded={docsOpen}
                aria-controls={docsId}
                data-testid="appt-docs-toggle"
                onClick={() => setDocsOpen((o) => !o)}
                className="mt-3 inline-flex min-h-10 items-center gap-1.5 rounded-xl bg-[#f1f4f8] px-3 text-sm font-semibold text-[#083050] sm:hidden"
              >
                Documentos
                <span aria-hidden="true">{docsOpen ? "▴" : "▾"}</span>
              </button>
            ) : null}
            {canViewClient || canViewClinical || docAccess ? (
              <div
                id={docsId}
                role="group"
                aria-label="Declarações"
                className={`mt-3 flex-wrap items-center gap-2 ${docsOpen ? "flex" : "hidden sm:flex"}`}
              >
                {canViewClient ? (
                  attended ? (
                    <Link
                      href={`/agenda/declaracao/${appt.id}`}
                      className="inline-flex min-h-10 items-center rounded-xl bg-[#f1f4f8] px-3 text-sm font-semibold text-[#083050] no-underline"
                    >
                      Declaração de presença
                    </Link>
                  ) : (
                    <span
                      aria-disabled="true"
                      title="Só depois de marcar «Chegou» ou «Concluída»."
                      className="inline-flex min-h-10 items-center rounded-xl bg-[#f6f5f1] px-3 text-sm font-semibold text-[#5b6b7a]"
                    >
                      Declaração de presença
                    </span>
                  )
                ) : null}
                {docAccess ? (
                  <DocumentLink
                    label="Declaração de inaptidão"
                    kind="unfitness"
                    route={docAccess.unfitness}
                    recordHref={(d) =>
                      `/clientes/${appt.clientId}/clinica?documento=inaptidao&data=${appt.dateKey}&especialidade=${d}`
                    }
                    appointmentHref={`/agenda/documento/${appt.id}?tipo=inaptidao`}
                  />
                ) : null}
                {docAccess ? (
                  <DocumentLink
                    label="Pedido de sessões"
                    kind="session_request"
                    route={docAccess.session_request}
                    recordHref={() =>
                      `/clientes/${appt.clientId}/clinica?documento=pedido-sessoes`
                    }
                    appointmentHref={`/agenda/documento/${appt.id}?tipo=pedido-sessoes`}
                  />
                ) : null}
                {canViewClient && !attended ? (
                  <span className="text-xs text-[#5b6b7a]">
                    A declaração de presença fica disponível depois de marcar
                    «Chegou» ou «Concluída».
                  </span>
                ) : null}
              </div>
            ) : null}
          </div>
          <button
            ref={closeRef}
            type="button"
            onClick={onClose}
            aria-label="Fechar"
            className="flex size-11 items-center justify-center rounded-xl bg-[#f1f3f6]"
          >
            <svg
              width="20"
              height="20"
              viewBox="0 0 24 24"
              fill="none"
              stroke="#0b1f33"
              strokeWidth="2"
              strokeLinecap="round"
              aria-hidden="true"
            >
              <path d="M6 6l12 12M18 6L6 18" />
            </svg>
          </button>
        </div>

        <div className="flex flex-wrap gap-x-7 gap-y-5 px-6 py-5">
          <div className="flex min-w-0 flex-[999_1_380px] flex-col gap-4">
            {/* Só o que tem valor; o estado fica só na coluna da direita. */}
            <dl className="grid grid-cols-2 gap-3 text-sm">
              <div>
                <dt className="text-muted">Profissional</dt>
                <dd className="mt-0.5 flex items-center gap-2 font-semibold">
                  <span
                    aria-hidden="true"
                    className="size-2.5 rounded-full"
                    style={{ background: staff?.color }}
                  />
                  {staff?.name ?? "—"}
                </dd>
              </div>
              <div>
                <dt className="text-muted">Serviço</dt>
                <dd className="mt-0.5 font-semibold">{appt.serviceName}</dd>
              </div>
              {resource ? (
                <div>
                  <dt className="text-muted">Sala</dt>
                  <dd className="mt-0.5 font-semibold">{resource.name}</dd>
                </div>
              ) : null}
              {appt.clientPhone ? (
                <div>
                  <dt className="text-muted">Telemóvel</dt>
                  <dd className="mt-0.5 font-semibold">
                    {formatPhone(appt.clientPhone)}
                  </dd>
                </div>
              ) : null}
              {price || (canManage && discounts.length) ? (
                <div>
                  <dt className="text-muted">Preço</dt>
                  {price ? (
                    <dd
                      className="mt-0.5 font-semibold"
                      data-testid="appt-price"
                    >
                      {price}
                      {appt.discountCents > 0 ? (
                        <span className="text-muted block text-xs font-normal">
                          com desconto de {formatEuros(appt.discountCents)}
                        </span>
                      ) : null}
                    </dd>
                  ) : null}
                  {canManage && (discounts.length || appt.discountId) ? (
                    <select
                      aria-label="Desconto"
                      className="mt-1 h-9 max-w-full rounded-[10px] border-0 bg-[#f6f5f1] px-2 text-sm shadow-[inset_0_0_0_1px_#e6e2d9]"
                      value={appt.discountId ?? ""}
                      disabled={pending}
                      onChange={(e) => changeDiscount(e.target.value)}
                    >
                      <option value="">Sem desconto</option>
                      {discounts.map((d) => (
                        <option key={d.id} value={d.id}>
                          {d.name} ({discountValueLabel(d)})
                        </option>
                      ))}
                      {appt.discountId &&
                      !discounts.some((d) => d.id === appt.discountId) ? (
                        <option value={appt.discountId}>Desconto atual</option>
                      ) : null}
                    </select>
                  ) : null}
                </div>
              ) : null}
            </dl>
            {canPay ? (
              <AppointmentPayment
                key={`${appt.id}-${appt.status}-${appt.discountCents}-${paidTick}`}
                appointmentId={appt.id}
                clientId={appt.clientId}
                cancelled={cancelled}
                onChanged={onChanged}
                onCheckout={() => setSelling(true)}
              />
            ) : null}
            {appt.attendance ? (
              <p
                data-testid="appt-attendance"
                className={`rounded-xl p-3 text-sm ${
                  appt.attendanceSerious
                    ? "bg-[#fbeceb] text-[#8a1c14]"
                    : "bg-[#fbf6ec] text-[#5c4415]"
                }`}
              >
                <span aria-hidden="true">⚠ </span>
                {appt.attendance}.
              </p>
            ) : null}
            <NoShowContactBox
              key={`${appt.id}-${appt.status}`}
              appointmentId={appt.id}
              status={appt.status}
              startsAt={appt.startsAt}
            />
            {appt.packAlerts.length ? (
              <div
                data-testid="appt-pack-alert"
                className="rounded-xl bg-[#eef3f8] p-3 text-sm text-[#083050]"
              >
                {appt.packAlerts.map((t) => (
                  <p key={t}>{t}.</p>
                ))}
                <p className="mt-1 text-xs text-[#4a5b6b]">
                  Boa altura para propor a renovação.
                </p>
              </div>
            ) : null}
            {appt.insurance ? (
              <p
                data-testid="appt-insurance"
                className="rounded-xl bg-[#eef3f8] p-3 text-sm text-[#083050]"
              >
                {appt.insurance}. Paga a sessão; o reembolso é pedido pelo
                cliente.
              </p>
            ) : null}
            {appt.agendaNote ? (
              <p className="rounded-xl bg-[#fbf6ec] p-3 text-sm">
                <span className="block text-xs text-[#5c4415]">
                  Observação do cliente
                </span>
                {appt.agendaNote}
              </p>
            ) : null}
            <label className="flex flex-col gap-1 text-sm">
              <span className="text-muted">
                Nota interna (só a equipa vê; nada clínico aqui)
              </span>
              <textarea
                value={note}
                onChange={(e) => setNote(e.target.value)}
                rows={2}
                maxLength={1000}
                disabled={!canManage}
                className="rounded-xl border-0 bg-[#f6f5f1] px-3 py-2 shadow-[inset_0_0_0_1px_#e6e2d9] outline-none focus:ring-4 focus:ring-[#083050]/20"
              />
            </label>
            {canManage ? (
              <button
                type="button"
                onClick={saveNote}
                disabled={pending || note === (appt.internalNote ?? "")}
                className="self-start rounded-[10px] bg-[#f1f4f8] px-4 py-2.5 text-sm font-semibold text-[#083050] disabled:opacity-50"
              >
                Guardar nota
              </button>
            ) : null}
          </div>

          {/* No telemóvel o estado vem primeiro (é o que a receção mais muda). */}
          <div className="flex flex-[1_1_240px] flex-col gap-2 max-sm:order-first">
            <span className="text-muted text-sm">
              Estado
              <span className="sr-only">
                : <span data-testid="appt-status">{statusLabel(appt)}</span>
              </span>
            </span>
            {clientConfirmedText(appt) ? (
              <p
                data-testid="appt-client-confirmed"
                className="rounded-xl bg-[#e3f1e7] px-3 py-2 text-sm font-semibold text-[#1d6b3a]"
              >
                ✓ {clientConfirmedText(appt)}
              </p>
            ) : null}
            {standbyText(appt) ? (
              <div
                data-testid="appt-standby"
                className="flex flex-col gap-2 rounded-xl bg-[#fdf1dc] px-3 py-2.5 text-sm text-[#5c3a08]"
              >
                <p className="font-semibold">{standbyText(appt)}</p>
                {canManage ? (
                  <>
                    <label className="flex items-center gap-2">
                      <input
                        type="checkbox"
                        className="size-5"
                        checked={notifyConfirm}
                        onChange={(e) => setNotifyConfirm(e.target.checked)}
                      />
                      Avisar o cliente por email ao confirmar
                    </label>
                    <button
                      type="button"
                      disabled={pending}
                      onClick={confirmNow}
                      data-testid="appt-standby-confirm"
                      className="h-11 rounded-xl bg-[#083050] px-4 font-semibold text-white"
                    >
                      Confirmar (o cliente vem)
                    </button>
                  </>
                ) : null}
              </div>
            ) : null}
            <div className="grid grid-cols-2 gap-2 sm:flex sm:flex-col">
              {STATUS_ORDER.map((s) => {
                const on = appt.status === s;
                return (
                  <button
                    key={s}
                    type="button"
                    aria-pressed={on}
                    disabled={!canManage || pending || on}
                    onClick={() => changeStatus(s)}
                    className="h-11 rounded-xl px-4 text-left font-semibold disabled:cursor-default"
                    style={
                      on
                        ? { background: "#083050", color: "#ffffff" }
                        : {
                            background: "#ffffff",
                            border: "1px solid #d5dbe2",
                            opacity: canManage ? 1 : 0.6,
                          }
                    }
                  >
                    {on ? "● " : ""}
                    {on ? statusLabel(appt) : STATUS_LABELS[s]}
                  </button>
                );
              })}
            </div>
            {canManage && !cancelled ? (
              <button
                type="button"
                onClick={onReschedule}
                className="h-11 rounded-xl border border-[#083050] bg-white px-4 text-left font-semibold text-[#083050]"
              >
                Reagendar
              </button>
            ) : null}
            {canManage && !cancelled ? (
              <div className="grid grid-cols-2 gap-2">
                <button
                  type="button"
                  onClick={onCopy}
                  className="h-11 rounded-[10px] bg-[#f1f4f8] px-4 font-semibold text-[#083050]"
                >
                  Copiar
                </button>
                <button
                  type="button"
                  onClick={onCut}
                  className="h-11 rounded-[10px] bg-[#f1f4f8] px-4 font-semibold text-[#083050]"
                >
                  Cortar
                </button>
              </div>
            ) : null}
            {canManage && !cancelled ? (
              confirmCancel ? (
                <div
                  ref={cancelRef}
                  data-testid="cancel-confirm"
                  className="flex flex-col gap-2 rounded-xl bg-[#fdecec] p-3 text-sm"
                >
                  <span>Cancelar esta marcação? A hora fica livre.</span>
                  {isStandby(appt) ? (
                    <p className="text-muted text-sm">
                      Em stand-by: o cliente não recebe nenhum email.
                    </p>
                  ) : (
                    <label className="flex items-center gap-2">
                      <input
                        type="checkbox"
                        className="size-5"
                        checked={notifyCancel}
                        onChange={(e) => setNotifyCancel(e.target.checked)}
                      />
                      Avisar o cliente por email
                    </label>
                  )}
                  <div className="flex flex-wrap gap-2">
                    <button
                      type="button"
                      disabled={pending}
                      onClick={() =>
                        changeStatus("cancelled_on_time", notifyCancel)
                      }
                      className="h-10 flex-1 rounded-lg bg-[#9b1c1c] px-3 font-semibold text-white"
                    >
                      {appt.seriesId ? "Só esta" : "Sim, cancelar"}
                    </button>
                    {appt.seriesId ? (
                      <button
                        type="button"
                        disabled={pending}
                        onClick={cancelRest}
                        className="h-10 flex-1 rounded-lg bg-[#9b1c1c] px-3 font-semibold text-white"
                      >
                        Esta e as seguintes
                      </button>
                    ) : null}
                    <button
                      type="button"
                      onClick={() => setConfirmCancel(false)}
                      className="h-10 flex-1 rounded-lg bg-[#f1f4f8] font-semibold text-[#083050]"
                    >
                      Não
                    </button>
                  </div>
                </div>
              ) : (
                <button
                  type="button"
                  onClick={() => setConfirmCancel(true)}
                  className="h-11 rounded-[10px] bg-[#f1f4f8] px-4 text-left font-semibold text-[#9b1c1c] text-[#083050]"
                >
                  Cancelar marcação
                </button>
              )
            ) : null}
            {cancelled ? (
              <p className="rounded-xl bg-[#f1f3f6] p-3 text-sm">
                Esta marcação está cancelada.
              </p>
            ) : null}
            {cancelled && freedSlotWaiting > 0 && onFillSlot ? (
              <div
                data-testid="freed-slot"
                className="flex flex-wrap items-center justify-between gap-2 rounded-xl bg-[#fbf6ec] p-3 text-sm text-[#5c4415]"
              >
                <span>
                  Esta hora ficou livre.{" "}
                  {freedSlotWaiting === 1
                    ? "Há 1 pessoa na lista de espera que pode vir."
                    : `Há ${freedSlotWaiting} pessoas na lista de espera que podem vir.`}
                </span>
                <button
                  type="button"
                  onClick={onFillSlot}
                  className="h-9 rounded-lg bg-[#083050] px-3 font-semibold text-white"
                >
                  Ver quem chamar
                </button>
              </div>
            ) : null}
          </div>
        </div>

        {/* Mensagens (erro, guardado); sem nada a dizer não ocupa espaço. */}
        <div
          className={
            error || saved || !canManage
              ? "border-t border-[#ece9e2] px-6 py-3"
              : "sr-only"
          }
          aria-live="polite"
        >
          {error ? (
            <p
              role="alert"
              data-testid="appt-error"
              className="text-sm text-[#8a1c1c]"
            >
              {error}
            </p>
          ) : saved ? (
            <p className="text-sm text-[#1f5139]">{saved}</p>
          ) : !canManage ? (
            <p className="text-muted text-sm">
              Só podes consultar esta marcação.
            </p>
          ) : null}
        </div>
      </div>
      {selling ? (
        <SaleDialog
          client={{ id: appt.clientId, name: appt.clientName }}
          appointmentId={appt.id}
          onClose={() => setSelling(false)}
          onDone={() => {
            setPaidTick((n) => n + 1);
            onChanged();
          }}
        />
      ) : null}
    </div>
  );
}

/**
 * Botão de um documento da marcação: leva à ficha clínica (quem acompanha) ou à
 * página da marcação (administrador, receção e outros com motivo); sem acesso,
 * fica apagado com o motivo.
 */
function DocumentLink({
  label,
  kind,
  route,
  recordHref,
  appointmentHref,
}: {
  label: string;
  kind: AppointmentDocument;
  route: DocumentRoute;
  recordHref: (discipline: string) => string;
  appointmentHref: string;
}) {
  if (route.route === "blocked") {
    const why = documentBlockText(kind, route.reason);
    return (
      <span
        aria-disabled="true"
        title={why}
        data-testid={`appt-doc-blocked-${kind}`}
        className="inline-flex min-h-10 items-center rounded-xl bg-[#f6f5f1] px-3 text-sm font-semibold text-[#5b6b7a]"
      >
        {label}
        <span className="sr-only"> — {why}</span>
      </span>
    );
  }
  return (
    <Link
      href={
        route.route === "record"
          ? recordHref(route.discipline)
          : appointmentHref
      }
      className="inline-flex min-h-10 items-center rounded-xl bg-[#f1f4f8] px-3 text-sm font-semibold text-[#083050] no-underline"
    >
      {label}
    </Link>
  );
}
