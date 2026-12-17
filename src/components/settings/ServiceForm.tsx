"use client";

import { useRouter } from "next/navigation";
import { useId, useState, useTransition } from "react";
import { saveService } from "@/app/(equipa)/definicoes/catalog-actions";
import {
  ONLINE_BOOKING,
  type FormErrors,
  type ServiceFormInput,
} from "@/lib/settings/catalog";
import { btnPrimary, inputCls } from "./useSave";

type Opt = { id: string; name: string };
type StaffOpt = Opt & { disciplines?: string[] };

/** Profissionais de uma especialidade (sugestão para um serviço novo). */
function staffOf(staff: StaffOpt[] | null, disciplineId: string) {
  return new Set(
    (staff ?? [])
      .filter((s) => s.disciplines?.includes(disciplineId))
      .map((s) => s.id),
  );
}

export function ServiceForm({
  id,
  initial,
  initialRooms,
  initialStaff,
  disciplines,
  rooms,
  staff,
}: {
  id?: string;
  initial: ServiceFormInput;
  initialRooms: string[];
  initialStaff: string[];
  disciplines: Opt[];
  rooms: Opt[];
  /** null = a pessoa não gere a equipa (não mostra quem faz o serviço). */
  staff: StaffOpt[] | null;
}) {
  const uid = useId();
  const router = useRouter();
  const [v, setV] = useState(initial);
  const [roomSel, setRoomSel] = useState(new Set(initialRooms));
  // Serviço novo: começa com quem é da especialidade e acompanha a mudança de
  // especialidade até se mexer à mão na lista.
  const [staffSel, setStaffSel] = useState(() =>
    id ? new Set(initialStaff) : staffOf(staff, initial.disciplineId),
  );
  const [staffTouched, setStaffTouched] = useState(false);
  const [errors, setErrors] = useState<FormErrors<ServiceFormInput>>({});
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null);
  const [pending, startTransition] = useTransition();

  const set = <K extends keyof ServiceFormInput>(
    k: K,
    val: ServiceFormInput[K],
  ) => {
    setMsg(null);
    setV((s) => ({ ...s, [k]: val }));
  };

  const text = (
    name:
      | "name"
      | "durationMin"
      | "bufferMin"
      | "price"
      | "maxParallel"
      | "insuranceCode",
    label: string,
    hint?: string,
    inputMode?: "numeric" | "decimal",
  ) => {
    const fid = `${uid}svc-${name}`;
    const err = errors[name];
    return (
      <div className="flex flex-col gap-1 text-sm">
        <label htmlFor={fid} className="font-semibold">
          {label}
        </label>
        <input
          id={fid}
          inputMode={inputMode}
          className={`${inputCls} w-full`}
          value={v[name] ?? ""}
          onChange={(e) => set(name, e.target.value)}
          aria-invalid={err ? true : undefined}
          aria-describedby={err || hint ? `${fid}-d` : undefined}
        />
        {err || hint ? (
          <span
            id={`${fid}-d`}
            className={err ? "text-[#8a1c1c]" : "text-muted"}
          >
            {err ?? hint}
          </span>
        ) : null}
      </div>
    );
  };

  const checks = (
    legend: string,
    opts: Opt[],
    sel: Set<string>,
    setSel: (s: Set<string>) => void,
    hint: string,
  ) => (
    <div role="group" aria-label={legend} className="flex flex-col gap-2">
      <p className="mb-1 text-sm font-semibold">{legend}</p>
      <p className="text-muted text-sm">{hint}</p>
      <div className="flex flex-wrap gap-2">
        {opts.map((o) => (
          <label
            key={o.id}
            className={`flex min-h-10 cursor-pointer items-center gap-2 rounded-xl border px-3 text-sm ${sel.has(o.id) ? "border-[#083050] bg-[#eaf0f6]" : "border-[#d5dbe2] bg-white"}`}
          >
            <input
              type="checkbox"
              checked={sel.has(o.id)}
              onChange={(e) => {
                setMsg(null);
                const n = new Set(sel);
                if (e.target.checked) n.add(o.id);
                else n.delete(o.id);
                setSel(n);
              }}
            />
            {o.name}
          </label>
        ))}
      </div>
    </div>
  );

  return (
    <form
      noValidate
      className="flex flex-col gap-5"
      onSubmit={(e) => {
        e.preventDefault();
        setMsg(null);
        startTransition(async () => {
          const r = await saveService({
            id,
            values: v,
            rooms: [...roomSel],
            staff: staff ? [...staffSel] : null,
          });
          if (!r.ok) {
            setErrors(r.errors ?? {});
            setMsg({ ok: false, text: r.message });
            return;
          }
          setErrors({});
          if (!id) router.push(`/definicoes/servicos/${r.id}?guardado=1`);
          else {
            setMsg({ ok: true, text: "Serviço guardado." });
            router.refresh();
          }
        });
      }}
    >
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
        <div className="flex flex-col gap-1 text-sm">
          <label htmlFor={`${uid}svc-discipline`} className="font-semibold">
            Especialidade
          </label>
          <select
            id={`${uid}svc-discipline`}
            className={`${inputCls} w-full`}
            value={v.disciplineId}
            onChange={(e) => {
              set("disciplineId", e.target.value);
              if (!id && !staffTouched)
                setStaffSel(staffOf(staff, e.target.value));
            }}
          >
            {disciplines.map((d) => (
              <option key={d.id} value={d.id}>
                {d.name}
              </option>
            ))}
          </select>
        </div>
        {text("name", "Nome do serviço")}
        {text(
          "durationMin",
          "Duração (minutos)",
          "Já com registos e limpeza.",
          "numeric",
        )}
        {text(
          "bufferMin",
          "Intervalo extra depois (minutos)",
          "Normalmente 0.",
          "numeric",
        )}
        {text(
          "price",
          "Preço (€)",
          "Ex.: 35 ou 35,50. Vazio = grátis.",
          "decimal",
        )}
        {text(
          "maxParallel",
          "Utentes ao mesmo tempo",
          "1 = exclusivo. Mais de 1 = o profissional pode acompanhar vários em paralelo.",
          "numeric",
        )}
        {text(
          "insuranceCode",
          "Código para os seguros",
          "Opcional. Vai na declaração para reembolso (ex.: 2340).",
        )}
        <div className="flex flex-col gap-1 text-sm">
          <label htmlFor={`${uid}svc-online`} className="font-semibold">
            Marcação online
          </label>
          <select
            id={`${uid}svc-online`}
            className={`${inputCls} w-full`}
            value={v.onlineBooking}
            onChange={(e) => set("onlineBooking", e.target.value)}
            aria-describedby={`${uid}svc-online-d`}
          >
            {Object.entries(ONLINE_BOOKING).map(([k, label]) => (
              <option key={k} value={k}>
                {label}
              </option>
            ))}
          </select>
          <span id={`${uid}svc-online-d`} className="text-muted">
            Quem pode marcar este serviço sozinho, na área de cliente.
          </span>
        </div>
      </div>
      <label className="flex items-center gap-2 text-sm">
        <input
          type="checkbox"
          checked={v.requiresConfirmation}
          onChange={(e) => set("requiresConfirmation", e.target.checked)}
        />
        Marcações online ficam “por confirmar” até a receção aceitar
      </label>

      {checks(
        "Salas onde pode ser feito",
        rooms,
        roomSel,
        setRoomSel,
        "Nenhuma escolhida = não precisa de sala.",
      )}
      {staff
        ? checks(
            "Quem faz este serviço",
            staff,
            staffSel,
            (n) => {
              setStaffTouched(true);
              setStaffSel(n);
            },
            id
              ? "Só estes profissionais o podem marcar."
              : "Já vêm escolhidos os profissionais desta especialidade. Só estes o podem marcar.",
          )
        : null}

      {id ? (
        <label className="flex items-center gap-2 text-sm">
          <input
            type="checkbox"
            checked={v.isActive}
            onChange={(e) => set("isActive", e.target.checked)}
          />
          Ativo (desligar para deixar de o marcar; o histórico fica)
        </label>
      ) : null}

      {msg ? (
        <p
          role={msg.ok ? "status" : "alert"}
          data-testid="service-result"
          className={`rounded-xl p-3 text-sm ${msg.ok ? "bg-[#e8f4ee] text-[#1f5139]" : "bg-[#fdecec] text-[#8a1c1c]"}`}
        >
          {msg.text}
        </p>
      ) : null}
      <button
        type="submit"
        disabled={pending}
        className={`${btnPrimary} self-start`}
      >
        {id ? "Guardar" : "Criar serviço"}
      </button>
    </form>
  );
}
