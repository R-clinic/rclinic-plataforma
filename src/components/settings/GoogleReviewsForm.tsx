"use client";

import { useId, useState } from "react";
import { saveGoogleReviews } from "@/app/(equipa)/definicoes/site/actions";
import { btnPrimary, inputCls, SaveMessage, useSave } from "./useSave";

const FINDER =
  "https://developers.google.com/maps/documentation/places/web-service/place-id";

export function GoogleReviewsForm({
  initial,
  hasKey,
}: {
  initial: { enabled: boolean; placeId: string };
  hasKey: boolean;
}) {
  const [v, setV] = useState(initial);
  const { msg, pending, run, clear } = useSave();
  const id = useId();
  return (
    <form
      className="flex flex-col gap-4"
      onSubmit={(e) => {
        e.preventDefault();
        run(() => saveGoogleReviews(v));
      }}
    >
      {!hasKey ? (
        <p
          className="rounded-xl bg-[#fbf7ef] p-3 text-sm text-[#6b5121]"
          data-testid="google-reviews-no-key"
        >
          Falta a chave do Google na Vercel (<code>GOOGLE_PLACES_API_KEY</code>
          ). Sem ela a secção não aparece no site, mesmo ligada.
        </p>
      ) : null}
      <label className="flex items-start gap-3 text-sm">
        <input
          type="checkbox"
          checked={v.enabled}
          onChange={(e) => {
            clear();
            setV((s) => ({ ...s, enabled: e.target.checked }));
          }}
          className="mt-0.5 size-5 accent-[#083050]"
        />
        <span>
          <span className="font-semibold">
            Mostrar as avaliações do Google na página inicial
          </span>
          <span className="text-muted block">
            Nota média, até 5 avaliações pela ordem do Google e «Ver todas no
            Google». Não se escolhem nem se guardam avaliações.
          </span>
        </span>
      </label>
      <div className="flex max-w-xl flex-col gap-1 text-sm">
        <label htmlFor={`${id}-place`} className="font-semibold">
          Place ID da clínica no Google
        </label>
        <input
          id={`${id}-place`}
          value={v.placeId}
          onChange={(e) => {
            clear();
            setV((s) => ({ ...s, placeId: e.target.value }));
          }}
          placeholder="ChIJ…"
          autoComplete="off"
          spellCheck={false}
          className={inputCls}
        />
        <span className="text-muted">
          Código do Google para a Rclinic (começa quase sempre por «ChIJ»).
          Encontra-se no{" "}
          <a
            href={FINDER}
            target="_blank"
            rel="noreferrer"
            className="font-semibold underline"
          >
            localizador de Place ID do Google
          </a>
          , procurando «Rclinic Vagos».
        </span>
      </div>
      <SaveMessage msg={msg} testId="google-reviews-result" />
      <button
        type="submit"
        disabled={pending}
        className={`${btnPrimary} self-start`}
      >
        Guardar avaliações
      </button>
    </form>
  );
}
