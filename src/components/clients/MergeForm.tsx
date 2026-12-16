"use client";

import { useId, useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { mergeClients } from "@/app/(equipa)/clientes/actions";

type Side = { id: string; name: string };

/** Escolher a ficha que fica, confirmar e juntar. */
export function MergeForm({
  a,
  b,
  blocked,
}: {
  a: Side;
  b: Side;
  /** Mensagem quando a BD já diz que não se podem juntar. */
  blocked: string | null;
}) {
  const uid = useId();
  const router = useRouter();
  const [keep, setKeep] = useState(a.id);
  const [confirmed, setConfirmed] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [pending, startTransition] = useTransition();
  const kept = keep === a.id ? a : b;
  const gone = keep === a.id ? b : a;

  function submit(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    startTransition(async () => {
      const r = await mergeClients(kept.id, gone.id, confirmed);
      if (!r.ok) {
        setError(r.message);
        return;
      }
      router.push(`/clientes/${kept.id}?juntou=1`);
    });
  }

  return (
    <form
      onSubmit={submit}
      aria-label="Juntar as duas fichas"
      className="shadow-card flex flex-col gap-4 rounded-[22px] bg-white p-5"
    >
      <fieldset className="flex flex-col gap-2">
        <legend className="mb-1 font-semibold">Que ficha fica?</legend>
        {[a, b].map((s) => (
          <label
            key={s.id}
            className="flex min-h-11 items-center gap-3 rounded-xl bg-[#f6f5f1] px-3 py-2 shadow-[inset_0_0_0_1px_#e6e2d9]"
          >
            <input
              type="radio"
              name={`${uid}-keep`}
              value={s.id}
              checked={keep === s.id}
              onChange={() => setKeep(s.id)}
              className="size-5 accent-[#083050]"
            />
            <span className="font-semibold">{s.name}</span>
          </label>
        ))}
      </fieldset>
      <p className="text-sm text-[#33475a]">
        Tudo o que está em <strong>{gone.name}</strong> passa para{" "}
        <strong>{kept.name}</strong>. Os dados que faltarem em {kept.name} (NIF,
        data de nascimento, contactos, morada…) são preenchidos com os da outra
        ficha; o que já lá está não muda. A outra ficha fica desativada, com a
        indicação de que foi junta. <strong>Não se pode desfazer</strong> aqui.
      </p>
      <label className="flex items-start gap-3 text-sm">
        <input
          type="checkbox"
          checked={confirmed}
          onChange={(e) => setConfirmed(e.target.checked)}
          className="mt-0.5 size-5 shrink-0 accent-[#083050]"
        />
        <span>
          Confirmo que as duas fichas são da <strong>mesma pessoa</strong>.
        </span>
      </label>
      {blocked ? (
        <p
          role="alert"
          className="rounded-xl bg-[#fdecec] p-3 text-sm text-[#8a2a1f]"
        >
          {blocked}
        </p>
      ) : null}
      {error ? (
        <p
          role="alert"
          className="rounded-xl bg-[#fdecec] p-3 text-sm text-[#8a2a1f]"
        >
          {error}
        </p>
      ) : null}
      <div>
        <button
          type="submit"
          disabled={pending || !confirmed || Boolean(blocked)}
          className="h-11 rounded-xl bg-[#083050] px-5 font-semibold text-white disabled:opacity-50"
        >
          {pending ? "A juntar…" : "Juntar fichas"}
        </button>
      </div>
    </form>
  );
}
