"use client";

import { useId, useState } from "react";
import {
  addMembership,
  endMembership,
  saveTemplate,
  waitlistAccept,
  waitlistAdd,
  waitlistCancel,
} from "@/app/(equipa)/aulas/actions";
import type { ClientHit } from "@/app/(equipa)/agenda/actions";
import { ClientPicker } from "@/components/agenda/ClientPicker";
import {
  btnPrimary,
  btnSecondary,
  inputCls,
  SaveMessage,
  useSave,
} from "@/components/settings/useSave";
import { PlanSuggestionBox } from "./PlanSuggestionBox";
import type { PlanSuggestion } from "@/lib/pilates/products";
import type { TemplateInput } from "@/lib/pilates/forms";
import { WEEKDAYS, weekdayName } from "@/lib/pilates/labels";
import type { TemplateView } from "@/lib/pilates/queries";
import { templateFromSlot, type SlotPreset } from "@/lib/pilates/slot";
import { formatDateKey } from "@/lib/time/format";

type Options = {
  services: {
    id: string;
    name: string;
    durationMin: number;
    staff: { id: string; name: string }[];
  }[];
  rooms: { id: string; name: string; capacity: number }[];
};

const pill = "rounded-full px-2 py-0.5 text-xs font-semibold";

function TemplateForm({
  initial,
  id,
  options,
  onDone,
  onSaved,
}: {
  initial: TemplateInput;
  id?: string;
  options: Options;
  onDone: () => void;
  onSaved: (message: string) => void;
}) {
  const [v, setV] = useState(initial);
  const { msg, pending, run, clear } = useSave();
  const uid = useId();
  const set = <K extends keyof TemplateInput>(k: K, val: TemplateInput[K]) => {
    clear();
    setV((s) => ({ ...s, [k]: val }));
  };
  const service = options.services.find((s) => s.id === v.serviceId);
  const room = options.rooms.find((r) => r.id === v.resourceId);
  const field = (
    k: keyof TemplateInput,
    label: string,
    el: React.ReactNode,
  ) => (
    <div className="flex flex-col gap-1 text-sm">
      <label htmlFor={`${uid}-${k}`} className="font-semibold">
        {label}
      </label>
      {el}
    </div>
  );

  if (!options.services.length)
    return (
      <p className="rounded-xl bg-[#fff4dd] p-3 text-sm text-[#6b4b12]">
        Primeiro cria um serviço de Pilates em Definições → Serviços e escolhe
        quem o dá.
      </p>
    );

  return (
    <form
      className="shadow-card flex flex-col gap-4 rounded-xl bg-white p-4"
      onSubmit={(e) => {
        e.preventDefault();
        run(async () => {
          const r = await saveTemplate({ id, values: v });
          if (r.ok) onSaved(r.message);
          return r;
        });
      }}
    >
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
        {field(
          "name",
          "Nome da turma",
          <input
            id={`${uid}-name`}
            className={inputCls}
            maxLength={80}
            placeholder="Ex.: Pilates segunda 18h"
            value={v.name}
            onChange={(e) => set("name", e.target.value)}
          />,
        )}
        {field(
          "serviceId",
          "Serviço",
          <select
            id={`${uid}-serviceId`}
            className={inputCls}
            value={v.serviceId}
            onChange={(e) => {
              const s = options.services.find((x) => x.id === e.target.value);
              set("serviceId", e.target.value);
              if (s) {
                set("durationMin", String(s.durationMin));
                if (!s.staff.some((x) => x.id === v.staffId))
                  set("staffId", s.staff[0]?.id ?? "");
              }
            }}
          >
            {options.services.map((s) => (
              <option key={s.id} value={s.id}>
                {s.name}
              </option>
            ))}
          </select>,
        )}
        {field(
          "staffId",
          "Instrutor",
          <select
            id={`${uid}-staffId`}
            className={inputCls}
            value={v.staffId}
            onChange={(e) => set("staffId", e.target.value)}
          >
            <option value="">Escolher…</option>
            {(service?.staff ?? []).map((s) => (
              <option key={s.id} value={s.id}>
                {s.name}
              </option>
            ))}
          </select>,
        )}
        {field(
          "resourceId",
          "Estúdio",
          <select
            id={`${uid}-resourceId`}
            className={inputCls}
            value={v.resourceId}
            onChange={(e) => {
              const r = options.rooms.find((x) => x.id === e.target.value);
              set("resourceId", e.target.value);
              if (r && !id) set("capacity", String(r.capacity));
            }}
          >
            <option value="">Escolher…</option>
            {options.rooms.map((r) => (
              <option key={r.id} value={r.id}>
                {r.name} ({r.capacity} lugares)
              </option>
            ))}
          </select>,
        )}
        {field(
          "weekday",
          "Dia da semana",
          <select
            id={`${uid}-weekday`}
            className={inputCls}
            value={v.weekday}
            onChange={(e) => set("weekday", e.target.value)}
          >
            {WEEKDAYS.map((d, i) => (
              <option key={d} value={String(i + 1)}>
                {d}
              </option>
            ))}
          </select>,
        )}
        <div className="flex gap-3">
          {field(
            "startTime",
            "Hora",
            <input
              id={`${uid}-startTime`}
              type="time"
              step={300}
              className={inputCls}
              value={v.startTime}
              onChange={(e) => set("startTime", e.target.value)}
            />,
          )}
          {field(
            "durationMin",
            "Minutos",
            <input
              id={`${uid}-durationMin`}
              inputMode="numeric"
              className={`${inputCls} w-24`}
              value={v.durationMin}
              onChange={(e) => set("durationMin", e.target.value)}
            />,
          )}
          {field(
            "capacity",
            `Lugares${room ? ` (máx. ${room.capacity})` : ""}`,
            <input
              id={`${uid}-capacity`}
              inputMode="numeric"
              className={`${inputCls} w-24`}
              value={v.capacity}
              onChange={(e) => set("capacity", e.target.value)}
            />,
          )}
        </div>
        {field(
          "startsOn",
          "Começa em",
          <input
            id={`${uid}-startsOn`}
            type="date"
            className={inputCls}
            value={v.startsOn}
            onChange={(e) => set("startsOn", e.target.value)}
          />,
        )}
        {field(
          "endsOn",
          "Termina em (opcional)",
          <input
            id={`${uid}-endsOn`}
            type="date"
            className={inputCls}
            value={v.endsOn}
            onChange={(e) => set("endsOn", e.target.value)}
          />,
        )}
        {field(
          "opensDaysBefore",
          "Inscrições online abrem (dias antes; vazio = sempre)",
          <input
            id={`${uid}-opensDaysBefore`}
            inputMode="numeric"
            className={`${inputCls} w-24`}
            value={v.opensDaysBefore}
            onChange={(e) => set("opensDaysBefore", e.target.value)}
          />,
        )}
      </div>
      {id && (
        <label className="flex items-center gap-2 text-sm">
          <input
            type="checkbox"
            className="size-5"
            checked={v.isActive}
            onChange={(e) => set("isActive", e.target.checked)}
          />
          Turma ativa (desligar cancela as aulas futuras; termina antes os
          lugares fixos)
        </label>
      )}
      <SaveMessage msg={msg} />
      <div className="flex gap-2">
        <button type="submit" disabled={pending} className={btnPrimary}>
          {id ? "Guardar turma" : "Criar turma"}
        </button>
        <button type="button" className={btnSecondary} onClick={onDone}>
          Fechar
        </button>
      </div>
    </form>
  );
}

function Members({
  t,
  today,
  canCreateClient,
}: {
  t: TemplateView;
  today: string;
  canCreateClient: boolean;
}) {
  const { msg, pending, run } = useSave();
  const [client, setClient] = useState<ClientHit | null>(null);
  const [startsOn, setStartsOn] = useState(today);
  const [lastDay, setLastDay] = useState<Record<string, string>>({});
  // Proposta para a mensalidade depois de dar ou terminar um lugar fixo.
  const [suggestion, setSuggestion] = useState<PlanSuggestion | null>(null);
  const uid = useId();
  const open = t.members.filter((m) => !m.endsOn).length;
  const full = open >= t.capacity;

  return (
    <div className="flex flex-col gap-3">
      <SaveMessage msg={msg} testId="members-result" />
      {suggestion && (
        <PlanSuggestionBox
          key={`${suggestion.clientId}-${suggestion.spots}-${suggestion.action}`}
          s={suggestion}
          canManage
          onClose={() => setSuggestion(null)}
        />
      )}
      <h4 className="font-semibold">
        Lugares fixos ({open}/{t.capacity})
      </h4>
      {t.members.length === 0 && (
        <p className="text-muted text-sm">Sem alunos fixos.</p>
      )}
      <ul
        className="flex flex-col gap-2"
        aria-label={`Alunos fixos de ${t.name}`}
      >
        {t.members.map((m) => (
          <li
            key={m.id}
            className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-[#ece9e2] p-3"
          >
            <span>
              <span className="font-semibold">{m.clientName}</span>
              <span className="text-muted text-sm">
                {" "}
                · desde {formatDateKey(m.startsOn)}
                {m.endsOn ? ` · último dia ${formatDateKey(m.endsOn)}` : ""}
              </span>
            </span>
            {!m.endsOn && (
              <span className="flex flex-wrap items-center gap-2 text-sm">
                <label className="flex items-center gap-2">
                  Último dia
                  <input
                    type="date"
                    className={`${inputCls} h-10`}
                    min={m.startsOn}
                    value={lastDay[m.id] ?? today}
                    onChange={(e) =>
                      setLastDay((s) => ({ ...s, [m.id]: e.target.value }))
                    }
                  />
                </label>
                <button
                  type="button"
                  disabled={pending}
                  className={btnSecondary}
                  onClick={() => {
                    if (confirm(`Terminar o lugar fixo de ${m.clientName}?`))
                      run(async () => {
                        const r = await endMembership(
                          m.id,
                          lastDay[m.id] ?? today,
                        );
                        setSuggestion(r.plan ?? null);
                        return r;
                      });
                  }}
                >
                  Terminar lugar
                </button>
              </span>
            )}
          </li>
        ))}
      </ul>

      <div className="flex flex-col gap-3 rounded-xl bg-[#f6f5f1] p-4">
        <span className="font-semibold">
          {full ? "Turma cheia — lista de espera" : "Novo lugar fixo"}
        </span>
        <ClientPicker
          value={client}
          onChange={setClient}
          canCreate={canCreateClient}
        />
        {!full && (
          <label
            className="flex items-center gap-2 text-sm"
            htmlFor={`${uid}-from`}
          >
            A partir de
            <input
              id={`${uid}-from`}
              type="date"
              className={`${inputCls} h-10`}
              min={today}
              value={startsOn}
              onChange={(e) => setStartsOn(e.target.value)}
            />
          </label>
        )}
        <div className="flex flex-wrap gap-2">
          {!full && (
            <button
              type="button"
              disabled={!client || pending}
              className={btnPrimary}
              onClick={() =>
                client &&
                run(async () => {
                  const r = await addMembership(t.id, client.id, startsOn);
                  if (r.ok) setClient(null);
                  setSuggestion(r.plan ?? null);
                  return r;
                })
              }
            >
              Dar lugar fixo
            </button>
          )}
          <button
            type="button"
            disabled={!client || pending}
            className={full ? btnPrimary : btnSecondary}
            onClick={() =>
              client &&
              run(async () => {
                const r = await waitlistAdd(client.id, { templateId: t.id });
                if (r.ok) setClient(null);
                return r;
              })
            }
          >
            Pôr na lista de espera
          </button>
        </div>
      </div>

      {t.waitlist.length > 0 && (
        <div className="flex flex-col gap-2">
          <h4 className="font-semibold">Lista de espera de lugar fixo</h4>
          <ol
            className="flex flex-col gap-2"
            aria-label={`Lista de espera de ${t.name}`}
          >
            {t.waitlist.map((w) => (
              <li
                key={w.id}
                className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-[#ece9e2] p-3"
              >
                <span>
                  <span className="font-semibold">{w.clientName}</span>{" "}
                  {w.status === "offered" ? (
                    <span className={`${pill} bg-[#fff4dd] text-[#6b4b12]`}>
                      Lugar oferecido até{" "}
                      {new Date(w.offerExpiresAt!).toLocaleString("pt-PT", {
                        timeZone: "Europe/Lisbon",
                        dateStyle: "short",
                        timeStyle: "short",
                      })}{" "}
                      — liga-lhe
                    </span>
                  ) : (
                    <span className={`${pill} bg-[#f3f0ea] text-[#33475a]`}>
                      À espera
                    </span>
                  )}
                </span>
                <span className="flex gap-2">
                  <button
                    type="button"
                    disabled={pending}
                    className={btnSecondary}
                    onClick={() => run(() => waitlistAccept(w.id))}
                  >
                    Aceitar lugar
                  </button>
                  <button
                    type="button"
                    disabled={pending}
                    className={btnSecondary}
                    onClick={() => run(() => waitlistCancel(w.id))}
                  >
                    Tirar da lista
                  </button>
                </span>
              </li>
            ))}
          </ol>
        </div>
      )}
    </div>
  );
}

export function TemplatesManager({
  templates,
  options,
  today,
  canCreateClient,
  preset = null,
}: {
  templates: TemplateView[];
  options: Options;
  today: string;
  canCreateClient: boolean;
  /** Veio da agenda («Criar turma aqui»): abre a turma nova já preenchida. */
  preset?: SlotPreset | null;
}) {
  const [editing, setEditing] = useState<string | "new" | null>(
    preset ? "new" : null,
  );
  const [open, setOpen] = useState<string | null>(null);
  const [showEnded, setShowEnded] = useState(false);
  const [notice, setNotice] = useState<{ ok: boolean; text: string } | null>(
    null,
  );
  const saved = (text: string) => {
    setNotice({ ok: true, text });
    setEditing(null);
  };
  const ended = (t: TemplateView) =>
    !t.isActive || (!!t.endsOn && t.endsOn < today);
  const current = showEnded ? templates : templates.filter((t) => !ended(t));
  const endedCount = templates.filter(ended).length;
  const first = options.services[0];
  const blank: TemplateInput = {
    name: "",
    serviceId: first?.id ?? "",
    staffId: first?.staff[0]?.id ?? "",
    resourceId: "",
    weekday: "1",
    startTime: "18:00",
    durationMin: String(first?.durationMin ?? 50),
    capacity: "",
    opensDaysBefore: "",
    startsOn: today,
    endsOn: "",
    isActive: true,
  };

  return (
    <div className="flex flex-col gap-4">
      <SaveMessage msg={notice} testId="template-result" />
      {editing === "new" ? (
        <TemplateForm
          initial={
            preset ? templateFromSlot(blank, preset, options, today) : blank
          }
          options={options}
          onDone={() => setEditing(null)}
          onSaved={saved}
        />
      ) : (
        <button
          type="button"
          className={`${btnPrimary} self-start`}
          onClick={() => setEditing("new")}
        >
          Nova turma
        </button>
      )}
      {templates.length === 0 && (
        <p className="text-muted">Ainda não há turmas.</p>
      )}
      <ul className="flex flex-col gap-3" aria-label="Turmas">
        {current.map((t) => (
          <li
            key={t.id}
            className="flex flex-col gap-3 rounded-2xl border border-[#d5dbe2] bg-white p-4"
          >
            <div className="flex flex-wrap items-start justify-between gap-3">
              <div className="flex flex-col gap-1">
                <span className="text-lg font-semibold">{t.name}</span>
                <span className="text-muted text-sm">
                  {weekdayName(t.weekday)} às {t.startTime} · {t.durationMin}{" "}
                  min · {t.room} · {t.instructor} ·{" "}
                  {t.members.filter((m) => !m.endsOn).length}/{t.capacity} fixos
                </span>
                {(!t.isActive || (t.endsOn && t.endsOn < today)) && (
                  <span
                    className={`${pill} self-start bg-[#f3f0ea] text-[#4a5b6b]`}
                  >
                    Terminada
                  </span>
                )}
                {t.endsOn && t.endsOn >= today && (
                  <span className="text-muted text-sm">
                    Termina a {formatDateKey(t.endsOn)}
                  </span>
                )}
                {t.startsOn > today && (
                  <span className="text-muted text-sm">
                    Começa a {formatDateKey(t.startsOn)}
                  </span>
                )}
              </div>
              <div className="flex gap-2">
                <button
                  type="button"
                  className={btnSecondary}
                  aria-expanded={open === t.id}
                  onClick={() => setOpen(open === t.id ? null : t.id)}
                >
                  Alunos fixos
                </button>
                <button
                  type="button"
                  className={btnSecondary}
                  onClick={() => setEditing(t.id)}
                >
                  Editar
                </button>
              </div>
            </div>
            {editing === t.id && (
              <TemplateForm
                id={t.id}
                options={options}
                onDone={() => setEditing(null)}
                onSaved={saved}
                initial={{
                  name: t.name,
                  serviceId: t.serviceId,
                  staffId: t.staffId,
                  resourceId: t.resourceId,
                  weekday: String(t.weekday),
                  startTime: t.startTime,
                  durationMin: String(t.durationMin),
                  capacity: String(t.capacity),
                  opensDaysBefore:
                    t.opensDaysBefore === null ? "" : String(t.opensDaysBefore),
                  startsOn: t.startsOn,
                  endsOn: t.endsOn ?? "",
                  isActive: t.isActive,
                }}
              />
            )}
            {open === t.id && (
              <Members t={t} today={today} canCreateClient={canCreateClient} />
            )}
          </li>
        ))}
      </ul>
      {endedCount > 0 && (
        <button
          type="button"
          className="self-start text-sm font-semibold underline"
          onClick={() => setShowEnded((v) => !v)}
        >
          {showEnded
            ? "Esconder turmas terminadas"
            : `Mostrar turmas terminadas (${endedCount})`}
        </button>
      )}
      <p className="text-muted text-sm">
        Para mudar o dia, a hora ou o estúdio de uma turma com alunos, cria uma
        turma nova e passa os lugares fixos (último dia na antiga, começo na
        nova). As aulas das próximas semanas geram-se sozinhas.
      </p>
    </div>
  );
}
