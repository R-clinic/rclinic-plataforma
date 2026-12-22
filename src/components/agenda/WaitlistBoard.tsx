"use client";

import { formatPhone } from "@/lib/phone";
import Link from "next/link";
import { useId, useMemo, useState, useTransition } from "react";
import type { ClientHit } from "@/app/(equipa)/agenda/actions";
import {
  addWaitlistEntry,
  removeWaitlistEntry,
  reopenWaitlistEntry,
  updateWaitlistEntry,
} from "@/app/(equipa)/agenda/espera/actions";
import { ClientPicker } from "./ClientPicker";
import {
  btnPrimary,
  btnSecondary,
  inputCls,
  SaveMessage,
} from "@/components/settings/useSave";
import {
  deadlineText,
  entryState,
  sortEntries,
  URGENCIES,
  URGENCY_LABELS,
  URGENCY_STYLE,
  type WaitlistDeadlines,
  type WaitlistEntry,
  type WaitlistUrgency,
} from "@/lib/agenda/waitlist";
import type { ClosedWaitlistEntry } from "@/lib/agenda/waitlist-data";
import { formatDate, formatDateKey } from "@/lib/time/format";

type Option = { id: string; name: string };
type Service = Option & { disciplineId: string };
type Staff = Option & { color: string };

type Ctx = {
  disciplines: Option[];
  services: Service[];
  staff: Staff[];
  staffServices: Record<string, string[]>;
  deadlines: WaitlistDeadlines;
  manageAll: boolean;
  myStaffId: string;
};

const URGENCY_BAR: Record<WaitlistUrgency, string> = {
  very_urgent: "#b42318",
  urgent: "#c26a12",
  normal: "#083050",
  low: "#9aa6b2",
};

type Filter = "all" | "attention" | WaitlistUrgency;

export function WaitlistBoard({
  entries,
  closed,
  todayKey,
  canCreateClient,
  canViewClient,
  canEditDeadlines,
  startClient,
  startOpen = false,
  startStaffIds,
  startNote,
  ...ctx
}: Ctx & {
  entries: WaitlistEntry[];
  closed: ClosedWaitlistEntry[];
  todayKey: string;
  canCreateClient: boolean;
  canViewClient: boolean;
  canEditDeadlines: boolean;
  startClient: ClientHit | null;
  /** Abrir logo o formulário (vindo da agenda), já com profissional e nota. */
  startOpen?: boolean;
  startStaffIds?: string[];
  startNote?: string;
}) {
  const [adding, setAdding] = useState(Boolean(startClient) || startOpen);
  const [filter, setFilter] = useState<Filter>("all");
  const [discipline, setDiscipline] = useState("");

  const states = useMemo(
    () =>
      new Map(
        entries.map((e) => [e.id, entryState(e, ctx.deadlines, todayKey)]),
      ),
    [entries, ctx.deadlines, todayKey],
  );
  const sorted = useMemo(
    () => sortEntries(entries, ctx.deadlines, todayKey),
    [entries, ctx.deadlines, todayKey],
  );
  const attention = entries.filter((e) => states.get(e.id)?.attention).length;
  const visible = sorted.filter(
    (e) =>
      (filter === "all" ||
        (filter === "attention"
          ? states.get(e.id)?.attention
          : e.urgency === filter)) &&
      (!discipline || e.disciplineId === discipline),
  );

  const chip = (value: Filter, label: string, n: number) => (
    <button
      key={value}
      type="button"
      aria-pressed={filter === value}
      onClick={() => setFilter(value)}
      className={`h-9 rounded-full px-3 text-sm font-semibold ${filter === value ? "bg-[#083050] text-white" : "shadow-card bg-white text-[#083050]"}`}
    >
      {label} <span className="opacity-75">({n})</span>
    </button>
  );

  return (
    <div className="flex flex-col gap-5">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="text-2xl font-semibold">Lista de espera</h1>
          <p className="text-sm text-[#4a5b6b]">
            Quem espera por uma consulta. Quando há uma vaga, a agenda sugere
            estas pessoas; ao marcar, saem da lista.
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          {canEditDeadlines ? (
            <Link
              href="/definicoes/lista-espera"
              className={`${btnSecondary} flex items-center`}
            >
              Prazos
            </Link>
          ) : null}
          <Link href="/agenda" className={`${btnSecondary} flex items-center`}>
            Voltar à agenda
          </Link>
          {!adding ? (
            <button
              type="button"
              className={btnPrimary}
              onClick={() => setAdding(true)}
            >
              Adicionar à lista
            </button>
          ) : null}
        </div>
      </div>

      {adding ? (
        <section className="shadow-card rounded-[22px] bg-white p-5">
          <h2 className="mb-3 text-lg font-semibold">Adicionar à lista</h2>
          <WaitlistForm
            ctx={ctx}
            canCreateClient={canCreateClient}
            startClient={startClient}
            startStaffIds={startStaffIds}
            startNote={startNote}
            onDone={() => setAdding(false)}
          />
        </section>
      ) : null}

      <div
        className="flex flex-wrap items-center gap-2"
        role="group"
        aria-label="Filtrar"
      >
        {chip("all", "Todas", entries.length)}
        {attention ? chip("attention", "Precisam de atenção", attention) : null}
        {URGENCIES.map((u) =>
          chip(
            u,
            URGENCY_LABELS[u],
            entries.filter((e) => e.urgency === u).length,
          ),
        )}
        <select
          aria-label="Filtrar por especialidade"
          className={`${inputCls} h-9 text-sm`}
          value={discipline}
          onChange={(e) => setDiscipline(e.target.value)}
        >
          <option value="">Todas as especialidades</option>
          {ctx.disciplines.map((d) => (
            <option key={d.id} value={d.id}>
              {d.name}
            </option>
          ))}
        </select>
      </div>

      {visible.length === 0 ? (
        <p className="shadow-card rounded-[22px] bg-white p-6 text-center text-[#4a5b6b]">
          {entries.length
            ? "Ninguém com este filtro."
            : "A lista de espera está vazia."}
        </p>
      ) : (
        <ul className="flex flex-col gap-3" aria-label="Em espera">
          {visible.map((e) => (
            <EntryCard
              key={e.id}
              entry={e}
              ctx={ctx}
              todayKey={todayKey}
              canViewClient={canViewClient}
            />
          ))}
        </ul>
      )}

      {closed.length ? (
        <details className="shadow-card rounded-[22px] bg-white p-5">
          <summary className="cursor-pointer font-semibold">
            Saíram da lista recentemente ({closed.length})
          </summary>
          <ul className="mt-3 flex flex-col divide-y divide-[#ece9e2]">
            {closed.map((c) => (
              <ClosedRow key={c.id} entry={c} />
            ))}
          </ul>
        </details>
      ) : null}
    </div>
  );
}

function EntryCard({
  entry: e,
  ctx,
  todayKey,
  canViewClient,
}: {
  entry: WaitlistEntry;
  ctx: Ctx;
  todayKey: string;
  canViewClient: boolean;
}) {
  const [mode, setMode] = useState<"view" | "edit" | "remove">("view");
  const [reason, setReason] = useState("");
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null);
  const [pending, start] = useTransition();
  const st = entryState(e, ctx.deadlines, todayKey);
  const names = e.staffIds
    .map((id) => ctx.staff.find((s) => s.id === id)?.name)
    .filter(Boolean);
  const uid = useId();

  return (
    <li
      data-testid="waitlist-entry"
      className="shadow-card overflow-hidden rounded-[18px] bg-white"
      style={{ boxShadow: `inset 4px 0 0 ${URGENCY_BAR[e.urgency]}` }}
    >
      <div className="flex flex-wrap items-start justify-between gap-3 p-4 pl-5">
        <div className="min-w-0 flex-1">
          <p className="flex flex-wrap items-center gap-2">
            {canViewClient ? (
              <Link
                href={`/clientes/${e.clientId}`}
                className="font-semibold hover:underline"
              >
                {e.clientName}
              </Link>
            ) : (
              <span className="font-semibold">{e.clientName}</span>
            )}
            <span
              className={`rounded-full px-2 py-0.5 text-xs font-semibold ${URGENCY_STYLE[e.urgency]}`}
            >
              {URGENCY_LABELS[e.urgency]}
            </span>
            {e.clientPhone ? (
              <span className="text-sm text-[#4a5b6b]">
                {formatPhone(e.clientPhone)}
              </span>
            ) : null}
          </p>
          <p className="mt-1 text-sm">
            {e.disciplineName}
            {e.serviceName ? ` · ${e.serviceName}` : ""} ·{" "}
            {names.length ? names.join(", ") : "qualquer profissional"}
          </p>
          <p className="mt-0.5 text-sm text-[#4a5b6b]">
            À espera há {st.waited} {st.waited === 1 ? "dia" : "dias"} ·{" "}
            <span
              data-testid="waitlist-deadline"
              className={
                st.overdue || st.daysLeft === 0
                  ? "font-semibold text-[#b42318]"
                  : undefined
              }
            >
              {deadlineText(st)}
            </span>
            {e.remindOn ? (
              <>
                {" "}
                ·{" "}
                <span
                  className={
                    st.remindDue ? "font-semibold text-[#b42318]" : undefined
                  }
                >
                  Lembrar em {formatDateKey(e.remindOn)}
                </span>
              </>
            ) : null}
          </p>
          {e.note ? (
            <p className="mt-1 text-sm whitespace-pre-line">{e.note}</p>
          ) : null}
        </div>
        {mode === "view" ? (
          <div className="flex flex-wrap gap-2">
            <Link
              href={`/agenda?vista=semana&data=${todayKey}&espera=${e.id}`}
              className={`${btnPrimary} flex h-10 items-center text-sm`}
            >
              Marcar
            </Link>
            <button
              type="button"
              className={btnSecondary}
              onClick={() => setMode("edit")}
            >
              Editar
            </button>
            <button
              type="button"
              className={btnSecondary}
              onClick={() => setMode("remove")}
            >
              Retirar
            </button>
          </div>
        ) : null}
      </div>
      {mode === "edit" ? (
        <div className="border-t border-[#ece9e2] p-4 pl-5">
          <WaitlistForm ctx={ctx} entry={e} onDone={() => setMode("view")} />
        </div>
      ) : null}
      {mode === "remove" ? (
        <form
          className="flex flex-wrap items-end gap-2 border-t border-[#ece9e2] p-4 pl-5"
          onSubmit={(ev) => {
            ev.preventDefault();
            start(async () => {
              const r = await removeWaitlistEntry(e.id, reason);
              if (!r.ok) setMsg({ ok: false, text: r.message });
            });
          }}
        >
          <label
            htmlFor={`${uid}-r`}
            className="flex flex-1 flex-col gap-1 text-sm"
          >
            Porque sai da lista?
            <input
              id={`${uid}-r`}
              className={inputCls}
              value={reason}
              maxLength={200}
              placeholder="Ex.: já não precisa, marcou noutro sítio"
              onChange={(ev) => setReason(ev.target.value)}
            />
          </label>
          <button type="submit" className={btnPrimary} disabled={pending}>
            Retirar da lista
          </button>
          <button
            type="button"
            className={btnSecondary}
            onClick={() => setMode("view")}
          >
            Cancelar
          </button>
          <div className="w-full">
            <SaveMessage msg={msg} />
          </div>
        </form>
      ) : null}
    </li>
  );
}

function ClosedRow({ entry: c }: { entry: ClosedWaitlistEntry }) {
  const [pending, start] = useTransition();
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null);
  return (
    <li className="flex flex-wrap items-center justify-between gap-2 py-2.5 text-sm">
      <span>
        <span className="font-semibold">{c.clientName}</span> ·{" "}
        {c.serviceName ?? c.disciplineName} ·{" "}
        {c.status === "booked"
          ? "Marcada"
          : `Retirada${c.closeReason ? ` (${c.closeReason})` : ""}`}{" "}
        em {formatDate(c.closedAt)}
      </span>
      <span className="flex items-center gap-2">
        <SaveMessage msg={msg} />
        <button
          type="button"
          className={btnSecondary}
          disabled={pending}
          onClick={() =>
            start(async () => {
              const r = await reopenWaitlistEntry(c.id);
              if (!r.ok) setMsg({ ok: false, text: r.message });
            })
          }
        >
          Voltar à lista
        </button>
      </span>
    </li>
  );
}

/** Formulário para juntar (com cliente) ou editar uma entrada. */
function WaitlistForm({
  ctx,
  entry,
  canCreateClient = false,
  startClient = null,
  startStaffIds,
  startNote,
  onDone,
}: {
  ctx: Ctx;
  entry?: WaitlistEntry;
  canCreateClient?: boolean;
  startClient?: ClientHit | null;
  startStaffIds?: string[];
  startNote?: string;
  onDone: () => void;
}) {
  const uid = useId();
  const [client, setClient] = useState<ClientHit | null>(startClient);
  const [disciplineId, setDisciplineId] = useState(entry?.disciplineId ?? "");
  const [serviceId, setServiceId] = useState(entry?.serviceId ?? "");
  const [staffIds, setStaffIds] = useState<string[]>(
    entry?.staffIds ??
      (ctx.manageAll ? (startStaffIds ?? []) : [ctx.myStaffId]),
  );
  const [urgency, setUrgency] = useState<WaitlistUrgency>(
    entry?.urgency ?? "normal",
  );
  const [remindOn, setRemindOn] = useState(entry?.remindOn ?? "");
  const [note, setNote] = useState(entry?.note ?? startNote ?? "");
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null);
  const [pending, start] = useTransition();

  const services = ctx.services.filter(
    (s) => !disciplineId || s.disciplineId === disciplineId,
  );
  // Profissionais que fazem o serviço (ou algum serviço da especialidade).
  const staffOptions = ctx.staff.filter((m) => {
    if (!ctx.manageAll && m.id !== ctx.myStaffId) return false;
    const offers = ctx.staffServices[m.id] ?? [];
    if (serviceId) return offers.includes(serviceId);
    if (disciplineId)
      return ctx.services.some(
        (s) => s.disciplineId === disciplineId && offers.includes(s.id),
      );
    return true;
  });

  function submit(ev: React.FormEvent) {
    ev.preventDefault();
    setMsg(null);
    const payload = {
      clientId: client?.id,
      disciplineId,
      serviceId,
      // Só os que ainda fazem sentido para a especialidade/serviço escolhidos.
      staffIds: staffIds.filter((id) => staffOptions.some((s) => s.id === id)),
      urgency,
      remindOn,
      note,
    };
    start(async () => {
      const r = entry
        ? await updateWaitlistEntry(entry.id, payload)
        : await addWaitlistEntry(payload);
      if (r.ok) onDone();
      else setMsg({ ok: false, text: r.message });
    });
  }

  const label = "flex flex-col gap-1 text-sm";
  return (
    <form className="flex flex-col gap-4" onSubmit={submit}>
      {!entry ? (
        <div className={label}>
          <span>Cliente</span>
          <ClientPicker
            value={client}
            onChange={setClient}
            canCreate={canCreateClient}
          />
        </div>
      ) : null}

      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
        <label htmlFor={`${uid}-d`} className={label}>
          Especialidade
          <select
            id={`${uid}-d`}
            className={inputCls}
            value={disciplineId}
            onChange={(ev) => {
              setDisciplineId(ev.target.value);
              setServiceId("");
            }}
          >
            <option value="">Escolher…</option>
            {ctx.disciplines.map((d) => (
              <option key={d.id} value={d.id}>
                {d.name}
              </option>
            ))}
          </select>
        </label>
        <label htmlFor={`${uid}-s`} className={label}>
          Serviço
          <select
            id={`${uid}-s`}
            className={inputCls}
            value={serviceId}
            onChange={(ev) => {
              const id = ev.target.value;
              setServiceId(id);
              const s = ctx.services.find((x) => x.id === id);
              if (s) setDisciplineId(s.disciplineId);
            }}
          >
            <option value="">Qualquer serviço da especialidade</option>
            {services.map((s) => (
              <option key={s.id} value={s.id}>
                {s.name}
              </option>
            ))}
          </select>
        </label>
      </div>

      <fieldset className="flex flex-col gap-2">
        <legend className="mb-1 text-sm">
          Profissional{" "}
          <span className="text-[#4a5b6b]">
            (nenhum escolhido = qualquer um)
          </span>
        </legend>
        <div className="flex flex-wrap gap-2">
          {staffOptions.map((m) => {
            const on = staffIds.includes(m.id);
            return (
              <label
                key={m.id}
                className={`flex h-10 cursor-pointer items-center gap-2 rounded-xl px-3 text-sm ${on ? "bg-[#e9eff5] font-semibold" : "bg-[#f6f5f1]"}`}
              >
                <input
                  type="checkbox"
                  checked={on}
                  onChange={() =>
                    setStaffIds((ids) =>
                      on ? ids.filter((x) => x !== m.id) : [...ids, m.id],
                    )
                  }
                  className="size-4"
                  style={{ accentColor: m.color }}
                />
                {m.name}
              </label>
            );
          })}
          {staffOptions.length === 0 ? (
            <p className="text-sm text-[#4a5b6b]">
              Ninguém faz esta especialidade/serviço.
            </p>
          ) : null}
        </div>
      </fieldset>

      <fieldset>
        <legend className="mb-1 text-sm">Urgência</legend>
        <div className="flex flex-wrap gap-2">
          {URGENCIES.map((u) => {
            const days = ctx.deadlines[u];
            return (
              <label
                key={u}
                className={`flex cursor-pointer flex-col rounded-xl px-3 py-2 text-sm ${urgency === u ? "ring-2 ring-[#083050]" : ""} ${URGENCY_STYLE[u]}`}
              >
                <span className="flex items-center gap-2 font-semibold">
                  <input
                    type="radio"
                    name={`${uid}-u`}
                    value={u}
                    checked={urgency === u}
                    onChange={() => setUrgency(u)}
                  />
                  {URGENCY_LABELS[u]}
                </span>
                <span className="text-xs">
                  {days == null
                    ? "sem prazo"
                    : `até ${days} ${days === 1 ? "dia" : "dias"}`}
                </span>
              </label>
            );
          })}
        </div>
      </fieldset>

      <div className="grid grid-cols-1 gap-3 sm:grid-cols-[200px_1fr]">
        <label htmlFor={`${uid}-r`} className={label}>
          Lembrar-me em (opcional)
          <input
            id={`${uid}-r`}
            type="date"
            className={inputCls}
            value={remindOn}
            onChange={(ev) => setRemindOn(ev.target.value)}
          />
        </label>
        <label htmlFor={`${uid}-n`} className={label}>
          Nota (disponibilidade, ex.: “só de manhã”; nada clínico aqui)
          <input
            id={`${uid}-n`}
            className={inputCls}
            value={note}
            maxLength={500}
            onChange={(ev) => setNote(ev.target.value)}
          />
        </label>
      </div>

      <SaveMessage msg={msg} />
      <div className="flex gap-2">
        <button type="submit" className={btnPrimary} disabled={pending}>
          {entry ? "Guardar" : "Pôr na lista de espera"}
        </button>
        <button type="button" className={btnSecondary} onClick={onDone}>
          Cancelar
        </button>
      </div>
    </form>
  );
}
