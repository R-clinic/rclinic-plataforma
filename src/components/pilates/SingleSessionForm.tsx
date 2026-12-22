"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useId, useState } from "react";
import { createSingleSession } from "@/app/(equipa)/aulas/actions";
import {
  btnPrimary,
  btnSecondary,
  inputCls,
  SaveMessage,
  useSave,
} from "@/components/settings/useSave";
import type { SingleSessionInput } from "@/lib/pilates/slot";

type Options = {
  services: {
    id: string;
    name: string;
    durationMin: number;
    staff: { id: string; name: string }[];
  }[];
  rooms: { id: string; name: string; capacity: number }[];
};

/**
 * Aula só num dia (sem turma, sem lugares fixos): aberta a partir da hora livre da
 * agenda do Pilates, já com o dia, a hora e o instrutor/estúdio da coluna.
 */
export function SingleSessionForm({
  initial,
  options,
  backHref,
  today,
}: {
  initial: SingleSessionInput;
  options: Options;
  backHref: string;
  today: string;
}) {
  const [v, setV] = useState(initial);
  const { msg, pending, run, clear } = useSave();
  const router = useRouter();
  const uid = useId();
  const set = <K extends keyof SingleSessionInput>(
    k: K,
    val: SingleSessionInput[K],
  ) => {
    clear();
    setV((s) => ({ ...s, [k]: val }));
  };
  const service = options.services.find((s) => s.id === v.serviceId);
  const room = options.rooms.find((r) => r.id === v.resourceId);
  const field = (
    k: keyof SingleSessionInput,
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
      className="shadow-card flex flex-col gap-4 rounded-[22px] bg-white p-5"
      data-testid="single-session-form"
      onSubmit={(e) => {
        e.preventDefault();
        run(async () => {
          const r = await createSingleSession(v);
          if (r.ok && r.id) router.push(`/aulas/aula/${r.id}`);
          return r;
        });
      }}
    >
      <div className="flex flex-col gap-1">
        <h2 className="text-lg font-semibold">Aula só neste dia</h2>
        <p className="text-sm text-[#5b6b7a]">
          Uma aula extra que não se repete e não tem lugares fixos. Depois de
          criada, inscreve os alunos na própria aula.
        </p>
      </div>
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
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
              if (r) set("capacity", String(r.capacity));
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
          "day",
          "Dia",
          <input
            id={`${uid}-day`}
            type="date"
            min={today}
            className={inputCls}
            value={v.day}
            onChange={(e) => set("day", e.target.value)}
          />,
        )}
        <div className="flex gap-3">
          {field(
            "time",
            "Hora",
            <input
              id={`${uid}-time`}
              type="time"
              step={300}
              className={inputCls}
              value={v.time}
              onChange={(e) => set("time", e.target.value)}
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
      </div>
      <SaveMessage msg={msg} testId="single-session-result" />
      <div className="flex flex-wrap gap-2">
        <button type="submit" disabled={pending} className={btnPrimary}>
          Criar aula
        </button>
        <Link
          href={backHref}
          className={`${btnSecondary} flex items-center no-underline`}
        >
          Voltar à agenda
        </Link>
      </div>
    </form>
  );
}
