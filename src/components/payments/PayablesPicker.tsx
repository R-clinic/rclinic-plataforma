"use client";

import { useRouter } from "next/navigation";
import { useId, useState, useTransition } from "react";
import { formatEuros } from "@/lib/money";
import {
  METHOD_NAME,
  totalOf,
  type OnlineMethod,
  type Payable,
} from "@/lib/payments/rules";
import { formatDateKey, formatHour } from "@/lib/time/format";

type Start = (
  keys: string[],
  method: OnlineMethod,
  phone: string,
) => Promise<{ ok: true; id: string } | { ok: false; message: string }>;

const card =
  "shadow-card flex flex-col gap-3 rounded-[22px] bg-white p-4 sm:p-5";

/**
 * Escolher o que pagar e como (MB WAY ou referência Multibanco).
 * `fixed`: pedido de pagamento da receção — paga-se tudo, só se escolhe como.
 */
export function PayablesPicker({
  lines,
  methods,
  start,
  hrefBase,
  fixed,
  initialKeys,
}: {
  lines: Payable[];
  methods: { mbway: boolean; mb_reference: boolean };
  start: Start;
  /** Para onde ir depois: hrefBase + id do pagamento. */
  hrefBase: string;
  fixed?: { amountCents: number };
  /** Linhas já escolhidas ao abrir (por omissão, as que estão em atraso). */
  initialKeys?: string[];
}) {
  const router = useRouter();
  const id = useId();
  const [picked, setPicked] = useState<Set<string>>(
    () =>
      new Set(initialKeys ?? lines.filter((l) => l.overdue).map((l) => l.key)),
  );
  const [method, setMethod] = useState<OnlineMethod>(
    methods.mbway ? "mbway" : "mb_reference",
  );
  const [phone, setPhone] = useState("");
  const [step, setStep] = useState<"pick" | "how">(fixed ? "how" : "pick");
  const [error, setError] = useState<string | null>(null);
  const [pending, startTransition] = useTransition();
  const total = fixed ? fixed.amountCents : totalOf(lines, picked);
  // Marcação online à espera do pagamento: só MB WAY (a referência demora dias).
  const holdUntil = fixed
    ? null
    : (lines
        .filter((l) => picked.has(l.key) && l.holdUntil)
        .map((l) => l.holdUntil as string)
        .sort()[0] ?? null);
  const usable = (m: OnlineMethod) =>
    methods[m] && !(holdUntil && m === "mb_reference");
  const chosen: OnlineMethod = usable(method) ? method : "mbway";

  const toggle = (k: string) =>
    setPicked((s) => {
      const n = new Set(s);
      if (n.has(k)) n.delete(k);
      else n.add(k);
      return n;
    });

  const submit = () =>
    startTransition(async () => {
      setError(null);
      const r = await start(fixed ? [] : [...picked], chosen, phone);
      if (r.ok) router.push(`${hrefBase}${r.id}`);
      else setError(r.message);
    });

  if (step === "pick") {
    return (
      <section aria-label="Por pagar" className={card}>
        <h2 className="text-lg font-bold text-[#083050]">Por pagar</h2>
        <ul className="flex flex-col">
          {lines.map((l) => (
            <li
              key={l.key}
              className="border-t border-[#f1eee8] first:border-0"
            >
              <label className="flex min-h-14 cursor-pointer items-center gap-3 py-2">
                <input
                  type="checkbox"
                  checked={picked.has(l.key)}
                  onChange={() => toggle(l.key)}
                  className="size-5 accent-[#083050]"
                  data-testid="payable"
                />
                <span className="flex flex-1 flex-col">
                  <span className="font-medium">{l.label}</span>
                  {l.dueOn ? (
                    <span className="text-sm text-[#5b6b7a]">
                      {l.kind === "pilates"
                        ? `${l.overdue ? "Prazo passou a" : "Até"} ${formatDateKey(l.dueOn)}`
                        : l.kind === "pack"
                          ? `Comprado a ${formatDateKey(l.dueOn)}`
                          : "Já realizada"}
                    </span>
                  ) : null}
                  {l.holdUntil ? (
                    <span
                      className="text-sm font-semibold text-[#8a4b12]"
                      data-testid="hold-until"
                    >
                      Pague até às {formatHour(new Date(l.holdUntil))} para
                      guardar a hora
                    </span>
                  ) : null}
                </span>
                <span className="flex flex-col items-end gap-1">
                  <strong>{formatEuros(l.amountCents)}</strong>
                  {l.overdue && l.kind !== "pack" ? (
                    <span className="rounded-full bg-[#fbeee0] px-2 py-0.5 text-xs font-semibold text-[#8a4b12]">
                      Em atraso
                    </span>
                  ) : null}
                </span>
              </label>
            </li>
          ))}
        </ul>
        <p className="flex justify-between border-t border-[#f1eee8] pt-3 font-bold">
          <span>Total escolhido</span>
          <span data-testid="pay-total">{formatEuros(total)}</span>
        </p>
        <button
          type="button"
          disabled={total <= 0}
          onClick={() => setStep("how")}
          className="h-12 rounded-xl bg-[#083050] font-semibold text-white disabled:opacity-50"
        >
          Pagar {formatEuros(total)}
        </button>
        <p className="text-sm text-[#5b6b7a]">
          Também pode pagar na receção, como até aqui.
        </p>
      </section>
    );
  }

  return (
    <section aria-label="Como pagar" className={card}>
      <h2 className="text-lg font-bold text-[#083050]">
        Pagar {formatEuros(total)}
      </h2>
      <fieldset className="flex flex-col gap-2">
        <legend className="sr-only">Forma de pagamento</legend>
        {(["mbway", "mb_reference"] as const).filter(usable).map((m) => (
          <label
            key={m}
            className={`flex min-h-14 cursor-pointer items-center gap-3 rounded-[14px] p-3 ${chosen === m ? "bg-white shadow-[inset_0_0_0_2px_#083050]" : "bg-[#f6f5f1] shadow-[inset_0_0_0_1px_#e6e2d9]"}`}
          >
            <input
              type="radio"
              name={`${id}-method`}
              checked={chosen === m}
              onChange={() => setMethod(m)}
              className="size-5 accent-[#083050]"
            />
            <span className="flex flex-col">
              <strong>{METHOD_NAME[m]}</strong>
              <span className="text-sm text-[#5b6b7a]">
                {m === "mbway"
                  ? "Confirma na app MB WAY, em segundos"
                  : "Paga no multibanco ou no banco online"}
              </span>
            </span>
          </label>
        ))}
      </fieldset>
      {holdUntil ? (
        <p className="rounded-xl bg-[#fbf6ec] p-3 text-sm text-[#5c4415]">
          Tem até às <strong>{formatHour(new Date(holdUntil))}</strong> para
          confirmar na app MB WAY. Depois disso a hora fica livre outra vez.
        </p>
      ) : null}
      {chosen === "mbway" ? (
        <label
          htmlFor={`${id}-phone`}
          className="flex flex-col gap-1 text-sm font-semibold"
        >
          N.º de telemóvel MB WAY
          <input
            id={`${id}-phone`}
            type="tel"
            inputMode="numeric"
            autoComplete="tel-national"
            value={phone}
            onChange={(e) => setPhone(e.target.value)}
            placeholder="912 345 678"
            className="h-12 rounded-xl bg-[#f6f5f1] px-3 text-base font-normal shadow-[inset_0_0_0_1px_#e6e2d9]"
          />
        </label>
      ) : null}
      {error ? (
        <p role="alert" className="text-sm font-semibold text-[#8a1c1c]">
          {error}
        </p>
      ) : null}
      <button
        type="button"
        disabled={pending}
        onClick={submit}
        className="h-12 rounded-xl bg-[#083050] font-semibold text-white disabled:opacity-60"
      >
        {pending
          ? "A preparar…"
          : chosen === "mbway"
            ? "Enviar pedido para o MB WAY"
            : "Gerar referência Multibanco"}
      </button>
      {!fixed ? (
        <button
          type="button"
          onClick={() => setStep("pick")}
          className="h-11 rounded-xl bg-[#f1f4f8] font-semibold text-[#083050]"
        >
          Voltar
        </button>
      ) : null}
    </section>
  );
}
