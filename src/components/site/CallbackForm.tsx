"use client";

import { useId, useState, useTransition } from "react";
import { requestCallbackAction } from "@/app/contactos/actions";
import {
  CALLBACK_KEEP_DAYS,
  PREFERRED_LABEL,
  type CallbackPreferred,
} from "@/lib/site/callback";

const field =
  "min-h-12 w-full rounded-xl bg-[#f6f5f1] px-3.5 text-base text-[#0b1f33] shadow-[inset_0_0_0_1px_#e6e2d9]";

/** «Prefere que lhe liguemos?» — nome, telemóvel e melhor altura. Sem texto livre. */
export function CallbackForm({ slug = null }: { slug?: string | null }) {
  const id = useId();
  const [name, setName] = useState("");
  const [phone, setPhone] = useState("");
  const [preferred, setPreferred] = useState<CallbackPreferred>("any");
  const [consent, setConsent] = useState(false);
  const [website, setWebsite] = useState("");
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null);
  const [pending, start] = useTransition();

  if (msg?.ok)
    return (
      <p
        role="status"
        data-testid="callback-done"
        className="m-0 rounded-xl bg-[#e8f4ee] p-4 text-base font-semibold text-[#1f5139]"
      >
        {msg.text}
      </p>
    );

  return (
    <form
      data-testid="callback-form"
      className="flex flex-col gap-4"
      onSubmit={(e) => {
        e.preventDefault();
        start(async () => {
          const r = await requestCallbackAction({
            name,
            phone,
            preferred,
            consent,
            slug,
            website,
          });
          setMsg({ ok: r.ok, text: r.message });
        });
      }}
    >
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
        <label htmlFor={`${id}-name`} className="flex flex-col gap-1.5">
          <span className="text-sm font-semibold text-[#33475a]">Nome</span>
          <input
            id={`${id}-name`}
            autoComplete="name"
            maxLength={80}
            required
            className={field}
            value={name}
            onChange={(e) => setName(e.target.value)}
          />
        </label>
        <label htmlFor={`${id}-phone`} className="flex flex-col gap-1.5">
          <span className="text-sm font-semibold text-[#33475a]">
            Telemóvel
          </span>
          <input
            id={`${id}-phone`}
            type="tel"
            autoComplete="tel"
            inputMode="tel"
            maxLength={20}
            required
            className={field}
            value={phone}
            onChange={(e) => setPhone(e.target.value)}
          />
        </label>
      </div>
      <fieldset className="m-0 flex flex-wrap gap-2 border-0 p-0">
        <legend className="mb-1.5 text-sm font-semibold text-[#33475a]">
          Melhor altura para ligarmos
        </legend>
        {(Object.keys(PREFERRED_LABEL) as CallbackPreferred[]).map((k) => (
          <label
            key={k}
            className={`flex min-h-11 cursor-pointer items-center rounded-xl px-4 text-[15px] font-semibold ${preferred === k ? "glass-pill text-[#083050]" : "bg-[#f1f4f8] text-[#33475a]"}`}
          >
            <input
              type="radio"
              name={`${id}-preferred`}
              value={k}
              checked={preferred === k}
              onChange={() => setPreferred(k)}
              className="sr-only"
            />
            {PREFERRED_LABEL[k]}
          </label>
        ))}
      </fieldset>
      {/* Escondido das pessoas: só os robôs o preenchem. */}
      <input
        type="text"
        name="website"
        tabIndex={-1}
        autoComplete="off"
        aria-hidden="true"
        className="hidden"
        value={website}
        onChange={(e) => setWebsite(e.target.value)}
      />
      <label className="flex items-start gap-2.5 text-sm text-[#33475a]">
        <input
          type="checkbox"
          className="mt-0.5 size-5 shrink-0"
          checked={consent}
          onChange={(e) => setConsent(e.target.checked)}
        />
        <span>
          Autorizo a Rclinic a ligar-me para responder a este pedido. Os dados
          servem só para isso e apagam-se {CALLBACK_KEEP_DAYS} dias depois.{" "}
          <a href="/privacidade" className="font-semibold underline">
            Privacidade
          </a>
        </span>
      </label>
      {msg && !msg.ok ? (
        <p role="alert" className="m-0 text-sm font-semibold text-[#8a1c1c]">
          {msg.text}
        </p>
      ) : null}
      <button
        type="submit"
        disabled={pending}
        className="bg-brand inline-flex min-h-13 items-center justify-center self-start rounded-[14px] px-6 text-[17px] font-bold text-white"
      >
        {pending ? "A enviar…" : "Peço que me liguem"}
      </button>
    </form>
  );
}

/** Cartão com o formulário, igual no site todo. */
export function CallbackCard({ slug = null }: { slug?: string | null }) {
  return (
    <div
      id="ligamos-lhe"
      className="shadow-card flex flex-col gap-4 rounded-[22px] bg-white p-6 sm:p-8"
    >
      <div className="flex flex-col gap-1.5">
        <h2 className="text-brand m-0 text-2xl font-bold">
          Prefere que lhe liguemos?
        </h2>
        <p className="m-0 text-base text-[#4a5b6b]">
          Deixe o seu contacto e a receção liga-lhe para marcar ou esclarecer
          dúvidas.
        </p>
      </div>
      <CallbackForm slug={slug} />
    </div>
  );
}
