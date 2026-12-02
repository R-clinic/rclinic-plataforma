"use client";

import { useRouter } from "next/navigation";
import { useId, useState, useTransition } from "react";
import { saveStaff } from "@/app/(equipa)/definicoes/equipa/actions";
import { STAFF_COLORS } from "@/lib/color";
import type { StaffFormErrors, StaffFormInput } from "@/lib/settings/staff";
import type { DisciplineOption, RoleOption } from "@/lib/settings/queries";

const input =
  "h-11 w-full rounded-xl border-0 bg-[#f6f5f1] shadow-[inset_0_0_0_1px_#e6e2d9] px-3 outline-none focus:border-[#083050] focus:ring-4 focus:ring-[#083050]/20 aria-[invalid=true]:border-[#9b1c1c]";

export function StaffForm({
  id,
  initial,
  roles,
  disciplines,
  emailLocked,
}: {
  id?: string;
  initial: StaffFormInput;
  roles: RoleOption[];
  disciplines: DisciplineOption[];
  /** Já tem conta: o email de entrada não se muda aqui. */
  emailLocked?: boolean;
}) {
  const uid = useId();
  const router = useRouter();
  const [v, setV] = useState(initial);
  const [errors, setErrors] = useState<StaffFormErrors>({});
  const [message, setMessage] = useState<string | null>(null);
  const [saved, setSaved] = useState(false);
  const [pending, startTransition] = useTransition();

  const set = <K extends keyof StaffFormInput>(
    k: K,
    val: StaffFormInput[K],
  ) => {
    setSaved(false);
    setV((s) => ({ ...s, [k]: val }));
  };

  function submit() {
    setMessage(null);
    setSaved(false);
    startTransition(async () => {
      const r = await saveStaff({ id, values: v });
      if (!r.ok) {
        setMessage(r.message);
        setErrors(r.errors ?? {});
        return;
      }
      setErrors({});
      if (!id) router.push(`/definicoes/equipa/${r.id}?nova=1`);
      else {
        setSaved(true);
        router.refresh();
      }
    });
  }

  const field = (
    name: "fullName" | "displayName" | "email" | "professionalId",
    label: string,
    hint?: string,
    extra?: { type?: string; disabled?: boolean },
  ) => {
    const fid = `${uid}staff-${name}`;
    const err = errors[name];
    return (
      <div className="flex flex-col gap-1 text-sm">
        <label htmlFor={fid} className="font-semibold">
          {label}
        </label>
        <input
          id={fid}
          className={`${input} disabled:bg-[#f1f3f6]`}
          type={extra?.type ?? "text"}
          disabled={extra?.disabled}
          value={v[name]}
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

  return (
    <form
      noValidate
      onSubmit={(e) => {
        e.preventDefault();
        submit();
      }}
      className="flex flex-col gap-5"
    >
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
        {field("fullName", "Nome completo")}
        {field(
          "displayName",
          "Nome na agenda",
          "Curto. Se ficar vazio, usa-se o primeiro e o último nome.",
        )}
        {field(
          "email",
          "Email",
          emailLocked
            ? "É o email com que entra; não se muda aqui."
            : "Para onde vai o convite.",
          { type: "email", disabled: emailLocked },
        )}
        {field(
          "professionalId",
          "N.º de cédula profissional",
          "Opcional. Aparece nos relatórios e declarações clínicas.",
        )}
        <div className="flex flex-col gap-1 text-sm">
          <label htmlFor={`${uid}staff-role`} className="font-semibold">
            Nível de acesso
          </label>
          <select
            id={`${uid}staff-role`}
            className={input}
            value={v.roleId}
            onChange={(e) => {
              const role = e.target.value;
              set("roleId", role);
              // Pessoa nova: a receção normalmente não tem agenda própria.
              if (!id) set("hasAgenda", !role.startsWith("reception"));
            }}
            aria-invalid={errors.roleId ? true : undefined}
          >
            {roles.map((r) => (
              <option key={r.id} value={r.id}>
                {r.name}
              </option>
            ))}
          </select>
          {errors.roleId ? (
            <span className="text-[#8a1c1c]">{errors.roleId}</span>
          ) : (
            <span className="text-muted" data-testid="role-description">
              {roles.find((r) => r.id === v.roleId)?.description ?? ""}
            </span>
          )}
        </div>
      </div>

      <div
        role="group"
        aria-label="Agenda e marcações online"
        className="flex flex-col gap-2 text-sm"
      >
        <p className="font-semibold">Agenda e marcações online</p>
        <label className="flex items-center gap-2">
          <input
            type="checkbox"
            checked={v.hasAgenda}
            onChange={(e) => set("hasAgenda", e.target.checked)}
          />
          Tem agenda própria (aparece como coluna na agenda)
        </label>
        <label className="flex items-center gap-2">
          <input
            type="checkbox"
            checked={v.hasAgenda && v.onlineBooking}
            disabled={!v.hasAgenda}
            onChange={(e) => set("onlineBooking", e.target.checked)}
          />
          Aceita marcações online (os clientes podem escolhê-lo no portal)
        </label>
        <div className="flex flex-wrap items-center gap-2">
          <label htmlFor={`${uid}staff-sort`}>Ordem na agenda</label>
          <input
            id={`${uid}staff-sort`}
            className={`${input} w-24`}
            inputMode="numeric"
            value={v.agendaSort}
            onChange={(e) => set("agendaSort", e.target.value)}
            aria-invalid={errors.agendaSort ? true : undefined}
          />
          <span className={errors.agendaSort ? "text-[#8a1c1c]" : "text-muted"}>
            {errors.agendaSort ?? "Os números mais baixos aparecem primeiro."}
          </span>
        </div>
      </div>

      <div
        role="group"
        aria-label="Especialidades"
        className="flex flex-col gap-2"
      >
        <p className="mb-1 text-sm font-semibold">Especialidades</p>
        <div className="flex flex-wrap gap-2">
          {disciplines.map((d) => {
            const on = v.disciplines.includes(d.id);
            return (
              <label
                key={d.id}
                className={`flex h-10 cursor-pointer items-center gap-2 rounded-xl border px-3 text-sm ${on ? "border-[#083050] bg-[#eaf0f6]" : "border-[#d5dbe2] bg-white"}`}
              >
                <input
                  type="checkbox"
                  checked={on}
                  onChange={(e) =>
                    set(
                      "disciplines",
                      e.target.checked
                        ? [...v.disciplines, d.id]
                        : v.disciplines.filter((x) => x !== d.id),
                    )
                  }
                />
                {d.name}
              </label>
            );
          })}
        </div>
        <span
          className={`text-sm ${errors.disciplines ? "text-[#8a1c1c]" : "text-muted"}`}
        >
          {errors.disciplines ??
            "Dá logo os serviços dessa especialidade (afinam-se em “Serviços e salas”)."}
        </span>
      </div>

      <div
        role="group"
        aria-label="Cor na agenda"
        className="flex flex-col gap-2"
      >
        <p className="mb-1 text-sm font-semibold">Cor na agenda</p>
        <div className="flex flex-wrap items-center gap-2">
          {STAFF_COLORS.map((c) => (
            <label key={c} className="cursor-pointer">
              <input
                type="radio"
                name="color"
                value={c}
                checked={v.color === c}
                onChange={() => set("color", c)}
                className="peer sr-only"
                aria-label={`Cor ${c}`}
              />
              <span
                aria-hidden="true"
                className="block size-9 rounded-full ring-offset-2 peer-checked:ring-3 peer-checked:ring-[#0b1f33] peer-focus-visible:ring-3 peer-focus-visible:ring-[#083050]"
                style={{ background: c }}
              />
            </label>
          ))}
          <label className="flex items-center gap-2 text-sm">
            Outra:
            <input
              type="color"
              value={v.color}
              onChange={(e) => set("color", e.target.value)}
              className="h-9 w-12 cursor-pointer rounded border border-[#d5dbe2]"
              aria-label="Escolher outra cor"
            />
          </label>
        </div>
        {errors.color ? (
          <span className="text-sm text-[#8a1c1c]">{errors.color}</span>
        ) : null}
      </div>

      {id ? (
        <label className="flex items-center gap-2 text-sm">
          <input
            type="checkbox"
            checked={v.isActive}
            onChange={(e) => set("isActive", e.target.checked)}
          />
          Ativo (desligar quando a pessoa sai da clínica: deixa de entrar e de
          aparecer na agenda; o histórico fica)
        </label>
      ) : null}

      {message ? (
        <p
          role="alert"
          data-testid="staff-form-error"
          className="rounded-xl bg-[#fdecec] p-3 text-sm text-[#8a1c1c]"
        >
          {message}
        </p>
      ) : saved ? (
        <p
          role="status"
          className="rounded-xl bg-[#e8f4ee] p-3 text-sm text-[#1f5139]"
        >
          Guardado.
        </p>
      ) : null}

      <button
        type="submit"
        disabled={pending}
        className="h-11 self-start rounded-xl bg-[#083050] px-5 font-semibold text-white disabled:opacity-60"
      >
        {id ? "Guardar" : "Adicionar"}
      </button>
    </form>
  );
}
