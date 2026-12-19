"use client";

import { useId, useState } from "react";
import { saveInvoicingSettings } from "@/app/(equipa)/definicoes/faturacao/actions";
import {
  btnPrimary,
  inputCls,
  SaveMessage,
  useSave,
} from "@/components/settings/useSave";
import {
  PRODUCT_GROUP_LABEL,
  PRODUCT_GROUPS,
} from "@/lib/billing/invoice-build";
import {
  type InvoicingForm,
  PAYMENT_METHODS,
} from "@/lib/billing/invoicing-settings";
import { ANY_METHOD_LABEL as METHOD_LABEL } from "@/lib/pilates/labels";

type Option = { id: number; name: string };
export type MoloniLists = {
  companies: Option[];
  documentSets: Option[];
  paymentMethods: Option[];
  maturityDates: Option[];
};

/** Lista do Moloni quando há ligação; sem ligação, número escrito à mão. */
function IdField({
  label,
  value,
  onChange,
  options,
  hint,
}: {
  label: string;
  value: string;
  onChange: (v: string) => void;
  options: Option[] | null;
  hint?: string;
}) {
  const id = useId();
  return (
    <label htmlFor={id} className="flex flex-col gap-1 text-sm">
      <span className="font-semibold">{label}</span>
      {options ? (
        <select
          id={id}
          className={inputCls}
          value={value}
          onChange={(e) => onChange(e.target.value)}
        >
          <option value="">— escolher —</option>
          {options.map((o) => (
            <option key={o.id} value={String(o.id)}>
              {o.name}
            </option>
          ))}
        </select>
      ) : (
        <input
          id={id}
          inputMode="numeric"
          className={inputCls}
          value={value}
          onChange={(e) => onChange(e.target.value)}
        />
      )}
      {hint ? <span className="text-xs text-[#5b6b7a]">{hint}</span> : null}
    </label>
  );
}

export function InvoicingSettingsForm({
  initial,
  lists,
}: {
  initial: InvoicingForm;
  /** null = modo de teste (sem chaves): os ids escrevem-se à mão. */
  lists: MoloniLists | null;
}) {
  const uid = useId();
  const { msg, pending, run } = useSave();
  const [f, setF] = useState<InvoicingForm>(initial);
  const set = <K extends keyof InvoicingForm>(k: K, v: InvoicingForm[K]) =>
    setF((x) => ({ ...x, [k]: v }));
  const check = (
    k: "enabled" | "autoIssue" | "sendEmail",
    label: string,
    hint: string,
  ) => (
    <label className="flex items-start gap-3 text-sm">
      <input
        type="checkbox"
        className="mt-1 h-4 w-4 accent-[#083050]"
        checked={f[k]}
        onChange={(e) => set(k, e.target.checked)}
      />
      <span>
        <span className="font-semibold">{label}</span>
        <span className="block text-xs text-[#5b6b7a]">{hint}</span>
      </span>
    </label>
  );

  return (
    <form
      aria-label="Definições da faturação"
      className="flex flex-col gap-6"
      onSubmit={(e) => {
        e.preventDefault();
        run(() => saveInvoicingSettings(f));
      }}
    >
      <fieldset className="shadow-card flex flex-col gap-4 rounded-[22px] bg-white p-5">
        <legend className="sr-only">Ligar</legend>
        {check(
          "enabled",
          "Faturar no Moloni a partir da app",
          "A Caixa passa a ter «Emitir fatura-recibo»: o número vem do Moloni.",
        )}
        {check(
          "autoIssue",
          "Emitir sozinho ao registar o pagamento",
          "Usa o NIF da ficha do cliente; sem NIF, vai como consumidor final (até ao limite abaixo).",
        )}
        {check(
          "sendEmail",
          "Enviar a fatura-recibo por email ao cliente",
          "Em PDF, para o email da ficha (só quando houver fornecedor de email).",
        )}
      </fieldset>

      <fieldset className="shadow-card grid gap-4 rounded-[22px] bg-white p-5 sm:grid-cols-3">
        <legend className="sr-only">Empresa e série</legend>
        <IdField
          label="Empresa"
          value={f.companyId}
          onChange={(v) => set("companyId", v)}
          options={lists?.companies ?? null}
        />
        <IdField
          label="Série das faturas-recibo"
          value={f.documentSetId}
          onChange={(v) => set("documentSetId", v)}
          options={lists?.documentSets.length ? lists.documentSets : null}
        />
        <IdField
          label="Prazo de vencimento (clientes novos)"
          value={f.maturityDateId}
          onChange={(v) => set("maturityDateId", v)}
          options={lists?.maturityDates.length ? lists.maturityDates : null}
          hint="Usado só ao criar no Moloni um cliente com NIF."
        />
        <label
          htmlFor={`${uid}-ex`}
          className="flex flex-col gap-1 text-sm sm:col-span-3"
        >
          <span className="font-semibold">Motivo de isenção de IVA</span>
          <input
            id={`${uid}-ex`}
            className={`${inputCls} w-32`}
            maxLength={3}
            value={f.exemptionReason}
            onChange={(e) => set("exemptionReason", e.target.value)}
          />
          <span className="text-xs text-[#5b6b7a]">
            Código da AT. M07 = isento ao abrigo do artigo 9.º do CIVA
            (confirmado pelo contabilista para todos os serviços).
          </span>
        </label>
      </fieldset>

      <fieldset className="shadow-card grid gap-4 rounded-[22px] bg-white p-5 sm:grid-cols-3">
        <legend className="mb-2 font-semibold">Formas de pagamento</legend>
        {PAYMENT_METHODS.map((m) => (
          <IdField
            key={m}
            label={METHOD_LABEL[m]}
            value={f.methods[m] ?? ""}
            onChange={(v) => set("methods", { ...f.methods, [m]: v })}
            options={lists?.paymentMethods.length ? lists.paymentMethods : null}
          />
        ))}
      </fieldset>

      <fieldset className="shadow-card grid gap-4 rounded-[22px] bg-white p-5 sm:grid-cols-2">
        <legend className="mb-2 font-semibold">
          Artigos no Moloni (referência)
        </legend>
        <p className="text-xs text-[#5b6b7a] sm:col-span-2">
          Cria estes artigos no Moloni (tipo serviço, isentos) com estas
          referências. Cada linha da fatura leva o nome do que se pagou (ex.:
          «Fisioterapia», «Mensalidade 2×/semana · dezembro de 2026»).
        </p>
        {PRODUCT_GROUPS.map((g) => (
          <label key={g} className="flex flex-col gap-1 text-sm">
            <span className="font-semibold">{PRODUCT_GROUP_LABEL[g]}</span>
            <input
              className={inputCls}
              maxLength={60}
              value={f.products[g] ?? ""}
              onChange={(e) =>
                set("products", { ...f.products, [g]: e.target.value })
              }
            />
          </label>
        ))}
      </fieldset>

      <fieldset className="shadow-card flex flex-col gap-2 rounded-[22px] bg-white p-5">
        <legend className="sr-only">Consumidor final</legend>
        <label htmlFor={`${uid}-max`} className="flex flex-col gap-1 text-sm">
          <span className="font-semibold">
            Consumidor final (sem NIF): só abaixo de
          </span>
          <span className="flex items-center gap-2">
            <input
              id={`${uid}-max`}
              inputMode="decimal"
              className={`${inputCls} w-36`}
              value={f.finalConsumerMax}
              onChange={(e) => set("finalConsumerMax", e.target.value)}
            />
            €
          </span>
          <span className="text-xs text-[#5b6b7a]">
            A partir deste valor a app pede o NIF (precaução, à espera do
            contabilista — dúvida n.º 31).
          </span>
        </label>
      </fieldset>

      <div className="flex flex-wrap items-center gap-3">
        <button type="submit" disabled={pending} className={btnPrimary}>
          Guardar
        </button>
        <SaveMessage msg={msg} testId="invoicing-result" />
      </div>
    </form>
  );
}
