"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useId, useState, useTransition } from "react";
import {
  saveClient,
  type ClientDuplicate,
} from "@/app/(equipa)/clientes/actions";
import {
  SEX_LABELS,
  SOURCE_SUGGESTIONS,
  type ClientFormErrors,
  type ClientFormInput,
} from "@/lib/clients/form";

const input =
  "h-11 w-full rounded-xl border-0 bg-[#f6f5f1] shadow-[inset_0_0_0_1px_#e6e2d9] px-3 outline-none focus:border-[#083050] focus:ring-4 focus:ring-[#083050]/20 aria-[invalid=true]:border-[#9b1c1c]";

type FieldProps = {
  name: keyof ClientFormInput;
  label: string;
  hint?: string;
  type?: string;
  inputMode?: "tel" | "email" | "numeric" | "text";
  autoComplete?: string;
  className?: string;
  /** Sugestões (datalist); pode escrever-se outra coisa. */
  suggestions?: readonly string[];
};

export function ClientForm({
  id,
  initial,
  staffOptions,
  discountOptions = [],
  contactsHidden = false,
}: {
  /** Sem id = cliente novo. */
  id?: string;
  initial: ClientFormInput;
  staffOptions: { id: string; name: string }[];
  /** Descontos ativos para o desconto habitual. */
  discountOptions?: { id: string; name: string }[];
  /** Sem acesso a telefone/email (o servidor também não os grava). */
  contactsHidden?: boolean;
}) {
  const uid = useId();
  const router = useRouter();
  const [values, setValues] = useState(initial);
  const [errors, setErrors] = useState<ClientFormErrors>({});
  const [message, setMessage] = useState<string | null>(null);
  const [dups, setDups] = useState<ClientDuplicate[]>([]);
  const [pending, startTransition] = useTransition();

  const set = (k: keyof ClientFormInput, v: string) =>
    setValues((s) => ({ ...s, [k]: v }));

  function submit(ignoreDuplicates = false) {
    setMessage(null);
    startTransition(async () => {
      const r = await saveClient({ id, values, ignoreDuplicates });
      if (r.ok) {
        router.push(`/clientes/${r.id}?guardado=1`);
        return;
      }
      setMessage(r.message);
      setErrors(r.errors ?? {});
      setDups(r.duplicates ?? []);
    });
  }

  function Field({
    name,
    label,
    hint,
    type = "text",
    inputMode,
    autoComplete = "off",
    className,
    suggestions,
  }: FieldProps) {
    const err = errors[name];
    const fid = `${uid}client-${name}`;
    const desc = err ? `${fid}-err` : hint ? `${fid}-hint` : undefined;
    return (
      <div className={`flex flex-col gap-1 text-sm ${className ?? ""}`}>
        <label htmlFor={fid} className="font-semibold">
          {label}
        </label>
        <input
          id={fid}
          name={name}
          type={type}
          inputMode={inputMode}
          autoComplete={autoComplete}
          className={input}
          value={values[name]}
          onChange={(e) => set(name, e.target.value)}
          aria-invalid={err ? true : undefined}
          aria-describedby={desc}
          list={suggestions ? `${fid}-list` : undefined}
        />
        {suggestions ? (
          <datalist id={`${fid}-list`}>
            {suggestions.map((o) => (
              <option key={o} value={o} />
            ))}
          </datalist>
        ) : null}
        {err ? (
          <span id={`${fid}-err`} className="text-[#8a1c1c]">
            {err}
          </span>
        ) : hint ? (
          <span id={`${fid}-hint`} className="text-muted">
            {hint}
          </span>
        ) : null}
      </div>
    );
  }

  return (
    <form
      noValidate
      onSubmit={(e) => {
        e.preventDefault();
        submit(false);
      }}
      className="flex flex-col gap-6"
    >
      <div
        role="group"
        aria-label="Contactos"
        className="grid grid-cols-1 gap-4 sm:grid-cols-2"
      >
        <p className="mb-2 text-lg font-semibold">Contactos</p>
        {Field({
          name: "fullName",
          label: "Nome completo",
          className: "sm:col-span-2",
        })}
        {contactsHidden ? (
          <p className="text-muted text-sm sm:col-span-2">
            O teu acesso não inclui o telefone nem o email dos clientes.
          </p>
        ) : (
          <>
            {Field({ name: "phone", label: "Telemóvel", inputMode: "tel" })}
            {Field({
              name: "phoneAlt",
              label: "Outro telefone",
              inputMode: "tel",
              hint: "Opcional",
            })}
            {Field({
              name: "email",
              label: "Email",
              type: "email",
              inputMode: "email",
              hint: "Opcional",
            })}
          </>
        )}
        {Field({
          name: "birthDate",
          label: "Data de nascimento",
          type: "date",
          hint: "Opcional",
        })}
        <div className="flex flex-col gap-1 text-sm">
          <label htmlFor={`${uid}client-sex`} className="font-semibold">
            Sexo
          </label>
          <select
            id={`${uid}client-sex`}
            name="sex"
            className={input}
            value={values.sex}
            onChange={(e) => set("sex", e.target.value)}
            aria-describedby={`${uid}client-sex-hint`}
          >
            <option value="">— não indicado —</option>
            {Object.entries(SEX_LABELS).map(([v, l]) => (
              <option key={v} value={v}>
                {l}
              </option>
            ))}
          </select>
          <span id={`${uid}client-sex-hint`} className="text-muted">
            Para os documentos dizerem «da utente» ou «do utente».
          </span>
        </div>
        {Field({
          name: "profession",
          label: "Profissão",
          hint: "Opcional",
          autoComplete: "organization-title",
        })}
      </div>

      <div
        role="group"
        aria-label="Faturação"
        className="grid grid-cols-1 gap-4 sm:grid-cols-2"
      >
        <p className="mb-2 text-lg font-semibold">Faturação</p>
        {Field({
          name: "nif",
          label: "NIF",
          inputMode: "numeric",
          hint: "Opcional",
        })}
        {Field({
          name: "billingName",
          label: "Nome na fatura",
          hint: "Se for diferente do nome do cliente",
        })}
        {Field({
          name: "billingAddress",
          label: "Morada",
          className: "sm:col-span-2",
        })}
        {Field({
          name: "postalCode",
          label: "Código postal",
          inputMode: "numeric",
          hint: "0000-000",
        })}
        {Field({ name: "city", label: "Localidade" })}
      </div>

      <div
        role="group"
        aria-label="Na clínica"
        className="grid grid-cols-1 gap-4 sm:grid-cols-2"
      >
        <p className="mb-2 text-lg font-semibold">Na clínica</p>
        <div className="flex flex-col gap-1 text-sm">
          <label
            htmlFor={`${uid}client-preferredStaffId`}
            className="font-semibold"
          >
            Profissional habitual
          </label>
          <select
            id={`${uid}client-preferredStaffId`}
            name="preferredStaffId"
            className={input}
            value={values.preferredStaffId}
            onChange={(e) => set("preferredStaffId", e.target.value)}
          >
            <option value="">— nenhum —</option>
            {staffOptions.map((s) => (
              <option key={s.id} value={s.id}>
                {s.name}
              </option>
            ))}
          </select>
        </div>
        {discountOptions.length || values.discountId ? (
          <div className="flex flex-col gap-1 text-sm">
            <label
              htmlFor={`${uid}client-discountId`}
              className="font-semibold"
            >
              Desconto habitual
            </label>
            <select
              id={`${uid}client-discountId`}
              name="discountId"
              className={input}
              value={values.discountId}
              onChange={(e) => set("discountId", e.target.value)}
            >
              <option value="">— nenhum —</option>
              {discountOptions.map((d) => (
                <option key={d.id} value={d.id}>
                  {d.name}
                </option>
              ))}
              {values.discountId &&
              !discountOptions.some((d) => d.id === values.discountId) ? (
                <option value={values.discountId}>Desconto desligado</option>
              ) : null}
            </select>
            <span className="text-muted">A agenda escolhe-o ao marcar.</span>
          </div>
        ) : null}
        {Field({
          name: "source",
          label: "Como nos conheceu",
          hint: "Escolhe da lista ou escreve outra coisa",
          suggestions: SOURCE_SUGGESTIONS,
        })}
        {Field({
          name: "legacyRef",
          label: "N.º no Zappy",
          hint: "Para a migração",
        })}
        <div className="flex flex-col gap-1 text-sm sm:col-span-2">
          <label htmlFor={`${uid}client-agendaNote`} className="font-semibold">
            Observação na agenda
          </label>
          <textarea
            id={`${uid}client-agendaNote`}
            name="agendaNote"
            rows={2}
            maxLength={300}
            className="rounded-xl border border-[#c3ccd5] px-3 py-2"
            value={values.agendaNote}
            onChange={(e) => set("agendaNote", e.target.value)}
            aria-invalid={errors.agendaNote ? true : undefined}
            aria-describedby={`${uid}client-agendaNote-hint`}
          />
          <span
            id={`${uid}client-agendaNote-hint`}
            className={errors.agendaNote ? "text-[#8a1c1c]" : "text-muted"}
          >
            {errors.agendaNote ??
              "Aparece nas marcações (ex.: “prefere de manhã”). Nada clínico aqui."}
          </span>
        </div>
      </div>

      {message ? (
        <div
          role="alert"
          data-testid="client-form-error"
          className="rounded-xl bg-[#fdecec] p-3 text-sm text-[#8a1c1c]"
        >
          {message}
          {dups.length ? (
            <ul className="mt-2 flex flex-col gap-1.5">
              {dups.map((d) => (
                <li key={d.id} className="flex flex-wrap items-center gap-2">
                  <Link
                    href={`/clientes/${d.id}`}
                    className="font-semibold underline"
                  >
                    {d.name}
                  </Link>
                  <span className="text-[#5c2a2a]">
                    mesmo {d.match.join(" e ")}
                  </span>
                </li>
              ))}
            </ul>
          ) : null}
        </div>
      ) : null}

      <div className="flex flex-wrap gap-2">
        <button
          type="submit"
          disabled={pending}
          className="h-11 rounded-xl bg-[#083050] px-5 font-semibold text-white disabled:opacity-60"
        >
          {id ? "Guardar alterações" : "Criar cliente"}
        </button>
        {dups.length ? (
          <button
            type="button"
            disabled={pending}
            onClick={() => submit(true)}
            className="h-11 rounded-[10px] bg-[#f1f4f8] px-4 font-semibold text-[#083050]"
          >
            É outra pessoa — guardar na mesma
          </button>
        ) : null}
        <Link
          href={id ? `/clientes/${id}` : "/clientes"}
          className="flex h-11 items-center rounded-xl px-3 font-semibold text-[#4a5b6b]"
        >
          Cancelar
        </Link>
      </div>
    </form>
  );
}
