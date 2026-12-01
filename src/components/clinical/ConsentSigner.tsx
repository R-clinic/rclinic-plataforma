"use client";

import { useRouter } from "next/navigation";
import { useId, useState, useTransition } from "react";
import { signConsent } from "@/app/(equipa)/clientes/[id]/consentimento/actions";
import {
  CONSENT_RELATION_LABEL,
  type ConsentRelation,
} from "@/lib/clinical/types";
import { SignaturePad } from "./SignaturePad";

type Tpl = { id: string; name: string; body: string; version: number };

/** Ecrã para o tablet: o utente lê o texto e assina com o dedo. */
export function ConsentSigner({
  clientId,
  clientName,
  templates,
}: {
  clientId: string;
  clientName: string;
  templates: Tpl[];
}) {
  const uid = useId();
  const router = useRouter();
  const [tplId, setTplId] = useState(
    templates.length === 1 ? templates[0].id : "",
  );
  const [name, setName] = useState(clientName);
  const [relation, setRelation] = useState<ConsentRelation>("self");
  const [sig, setSig] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [pending, start] = useTransition();
  const tpl = templates.find((t) => t.id === tplId);

  return (
    <form
      className="flex flex-col gap-5"
      onSubmit={(e) => {
        e.preventDefault();
        setError(null);
        start(async () => {
          const r = await signConsent({
            clientId,
            templateId: tplId,
            signerName: name,
            relation,
            signature: sig ?? "",
          });
          if (r.ok)
            router.push(
              `/clientes/${clientId}/consentimento/${r.id}?assinado=1`,
            );
          else setError(r.message);
        });
      }}
    >
      {templates.length > 1 ? (
        <label className="flex flex-col gap-1 text-sm font-semibold">
          Texto de consentimento
          <select
            className="h-12 rounded-xl border-0 bg-[#f6f5f1] px-3 text-base shadow-[inset_0_0_0_1px_#e6e2d9]"
            value={tplId}
            onChange={(e) => setTplId(e.target.value)}
          >
            <option value="">— escolher —</option>
            {templates.map((t) => (
              <option key={t.id} value={t.id}>
                {t.name}
              </option>
            ))}
          </select>
        </label>
      ) : null}
      {tpl ? (
        <>
          <article
            aria-label="Texto a assinar"
            className="shadow-card max-h-[50vh] overflow-y-auto rounded-2xl bg-white p-5 text-base leading-7 whitespace-pre-wrap"
          >
            <h2 className="mb-3 text-lg font-semibold">{tpl.name}</h2>
            {tpl.body}
            <p className="text-muted mt-3 text-xs">Versão {tpl.version}</p>
          </article>
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <div className="flex flex-col gap-1 text-sm">
              <label htmlFor={`${uid}-n`} className="font-semibold">
                Nome de quem assina
              </label>
              <input
                id={`${uid}-n`}
                className="h-12 rounded-xl border-0 bg-[#f6f5f1] px-3 text-base shadow-[inset_0_0_0_1px_#e6e2d9]"
                value={name}
                maxLength={120}
                onChange={(e) => setName(e.target.value)}
              />
            </div>
            <div className="flex flex-col gap-1 text-sm">
              <label htmlFor={`${uid}-r`} className="font-semibold">
                Quem assina
              </label>
              <select
                id={`${uid}-r`}
                className="h-12 rounded-xl border-0 bg-[#f6f5f1] px-3 text-base shadow-[inset_0_0_0_1px_#e6e2d9]"
                value={relation}
                onChange={(e) => setRelation(e.target.value as ConsentRelation)}
              >
                {(Object.keys(CONSENT_RELATION_LABEL) as ConsentRelation[]).map(
                  (r) => (
                    <option key={r} value={r}>
                      {CONSENT_RELATION_LABEL[r]}
                    </option>
                  ),
                )}
              </select>
            </div>
          </div>
          <div className="flex flex-col gap-1 text-sm">
            <p className="font-semibold">Assinatura</p>
            <SignaturePad onChange={setSig} />
          </div>
          {error ? (
            <p
              role="alert"
              className="rounded-xl bg-[#fdecec] p-3 text-sm text-[#8a1c1c]"
            >
              {error}
            </p>
          ) : null}
          <button
            type="submit"
            disabled={pending || !sig}
            className="h-14 rounded-xl bg-[#083050] text-lg font-semibold text-white disabled:opacity-50"
          >
            Li e assino
          </button>
        </>
      ) : null}
    </form>
  );
}
