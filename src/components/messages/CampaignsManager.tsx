"use client";

import { useId, useState, useSyncExternalStore, useTransition } from "react";
import {
  countRecipients,
  deleteCampaign,
  saveCampaign,
  sendCampaign,
} from "@/app/(equipa)/definicoes/campanhas/actions";
import {
  AUDIENCES,
  AUDIENCE_LABEL,
  audienceText,
  smsPreview,
  type CampaignAudience,
  type CampaignInput,
} from "@/lib/messages/campaigns";
import { btnPrimary, inputCls } from "@/components/settings/useSave";

export type CampaignListRow = {
  id: string;
  name: string;
  channel: "sms" | "email";
  subject: string | null;
  body: string;
  audience: CampaignAudience;
  months: number;
  status: "draft" | "sent";
  recipients: number | null;
  sent_at: string | null;
  created_at: string;
};

const EMPTY: CampaignInput = {
  name: "",
  channel: "email",
  subject: "",
  body: "",
  audience: "all",
  months: "6",
};

const dateFmt = new Intl.DateTimeFormat("pt-PT", {
  timeZone: "Europe/Lisbon",
  day: "2-digit",
  month: "2-digit",
  year: "numeric",
  hour: "2-digit",
  minute: "2-digit",
});

type Msg = { ok: boolean; text: string } | null;

function Note({ msg, testId }: { msg: Msg; testId: string }) {
  if (!msg) return null;
  return (
    <p
      role={msg.ok ? "status" : "alert"}
      data-testid={testId}
      className={`rounded-xl p-3 text-sm ${msg.ok ? "bg-[#e8f4ee] text-[#1f5139]" : "bg-[#fdecec] text-[#8a1c1c]"}`}
    >
      {msg.text}
    </p>
  );
}

/** Definições → Campanhas: escrever, contar quem recebe, enviar (só a quem autorizou). */
export function CampaignsManager({
  rows,
  appUrl,
  testMode,
}: {
  rows: CampaignListRow[];
  appUrl: string;
  testMode: { sms: boolean; email: boolean };
}) {
  const id = useId();
  const [v, setV] = useState<CampaignInput>(EMPTY);
  const [editing, setEditing] = useState<string | null>(null);
  const [msg, setMsg] = useState<Msg>(null);
  const [count, setCount] = useState<Msg>(null);
  const [listMsg, setListMsg] = useState<Msg>(null);
  const [confirm, setConfirm] = useState<{ id: string; n: number } | null>(
    null,
  );
  const [pending, start] = useTransition();
  const ready = useSyncExternalStore(
    () => () => {},
    () => true,
    () => false,
  );

  const set = <K extends keyof CampaignInput>(k: K, val: CampaignInput[K]) => {
    setMsg(null);
    setCount(null);
    setV((s) => ({ ...s, [k]: val }));
  };
  const sms = v.channel === "sms" ? smsPreview(v.body, appUrl) : null;
  const drafts = rows.filter((r) => r.status === "draft");
  const sent = rows.filter((r) => r.status === "sent");

  function save() {
    start(async () => {
      const r = await saveCampaign(v, editing);
      setMsg({ ok: r.ok, text: r.message });
      if (r.ok) {
        setV(EMPTY);
        setEditing(null);
      }
    });
  }

  function doCount() {
    start(async () => {
      const r = await countRecipients(v);
      setCount({ ok: r.ok, text: r.message });
    });
  }

  function askSend(row: CampaignListRow) {
    setListMsg(null);
    start(async () => {
      const r = await countRecipients({
        channel: row.channel,
        audience: row.audience,
        months: String(row.months),
      });
      if (!r.ok) setListMsg({ ok: false, text: r.message });
      else setConfirm({ id: row.id, n: r.count ?? 0 });
    });
  }

  function doSend(campaignId: string) {
    start(async () => {
      const r = await sendCampaign(campaignId);
      setConfirm(null);
      setListMsg({ ok: r.ok, text: r.message });
    });
  }

  function remove(campaignId: string) {
    start(async () => {
      const r = await deleteCampaign(campaignId);
      setListMsg({ ok: r.ok, text: r.message });
      if (r.ok && editing === campaignId) {
        setEditing(null);
        setV(EMPTY);
      }
    });
  }

  function edit(row: CampaignListRow) {
    setEditing(row.id);
    setMsg(null);
    setCount(null);
    setV({
      name: row.name,
      channel: row.channel,
      subject: row.subject ?? "",
      body: row.body,
      audience: row.audience,
      months: String(row.months),
    });
  }

  const needsMonths = v.audience === "recent" || v.audience === "lapsed";
  const testNote =
    (v.channel === "sms" && testMode.sms) ||
    (v.channel === "email" && testMode.email);

  return (
    <section aria-labelledby={`${id}-t`} className="flex flex-col gap-6">
      <h2 id={`${id}-t`} className="text-xl font-semibold">
        Campanhas
      </h2>
      <div className="shadow-card flex flex-col gap-2 rounded-2xl bg-white p-5 text-sm">
        <p>
          Promoções e novidades por email ou SMS.{" "}
          <strong>Só recebem os clientes que autorizaram</strong> (ficha do
          cliente → Comunicações, ou na área de cliente). Cada mensagem leva um
          link para deixar de receber.
        </p>
        <p className="text-muted">
          Publicidade em saúde: só informação verdadeira e verificável, sem
          prometer resultados. Nunca escrever nada sobre o tratamento ou a saúde
          de um cliente.
        </p>
      </div>

      <form
        aria-label="Nova campanha"
        data-ready={ready}
        className="shadow-card flex flex-col gap-4 rounded-2xl bg-white p-5"
        onSubmit={(e) => {
          e.preventDefault();
          save();
        }}
      >
        <h3 className="font-semibold">
          {editing ? "Editar rascunho" : "Nova campanha"}
        </h3>
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
          <label className="flex flex-col gap-1 text-sm" htmlFor={`${id}-name`}>
            <span className="font-semibold">Nome (só para a equipa)</span>
            <input
              id={`${id}-name`}
              className={inputCls}
              value={v.name}
              maxLength={120}
              onChange={(e) => set("name", e.target.value)}
            />
          </label>
          <fieldset className="flex flex-col gap-1 text-sm">
            <legend className="mb-1 font-semibold">Enviar por</legend>
            <div className="flex gap-4">
              {(["email", "sms"] as const).map((c) => (
                <label key={c} className="flex items-center gap-2">
                  <input
                    type="radio"
                    name={`${id}-channel`}
                    className="size-5"
                    checked={v.channel === c}
                    onChange={() => set("channel", c)}
                  />
                  {c === "email" ? "Email" : "SMS"}
                </label>
              ))}
            </div>
          </fieldset>
        </div>
        {v.channel === "email" ? (
          <label
            className="flex flex-col gap-1 text-sm"
            htmlFor={`${id}-subject`}
          >
            <span className="font-semibold">Assunto</span>
            <input
              id={`${id}-subject`}
              className={inputCls}
              value={v.subject}
              maxLength={150}
              onChange={(e) => set("subject", e.target.value)}
            />
          </label>
        ) : null}
        <label className="flex flex-col gap-1 text-sm" htmlFor={`${id}-body`}>
          <span className="font-semibold">Texto</span>
          <textarea
            id={`${id}-body`}
            rows={v.channel === "sms" ? 4 : 8}
            maxLength={2000}
            className={`${inputCls} h-auto py-2`}
            value={v.body}
            onChange={(e) => set("body", e.target.value)}
          />
          <span className="text-muted">
            Escreve {"{nome}"} para pôr o primeiro nome do cliente.
            {v.channel === "email"
              ? " Deixa uma linha em branco entre parágrafos."
              : ""}
          </span>
        </label>
        {sms ? (
          <div
            className={`rounded-xl p-3 text-sm ${sms.tooLong ? "bg-[#fdecec] text-[#8a1c1c]" : "bg-[#f6f5f1]"}`}
            data-testid="sms-count"
          >
            <p className="font-semibold">
              {sms.length} caracteres · {sms.parts} SMS por cliente
              {sms.tooLong ? " (máximo 3)" : ""}
            </p>
            <p className="text-muted mt-1 break-words">{sms.text}</p>
          </div>
        ) : null}
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
          <label className="flex flex-col gap-1 text-sm" htmlFor={`${id}-aud`}>
            <span className="font-semibold">Para quem</span>
            <select
              id={`${id}-aud`}
              className={inputCls}
              value={v.audience}
              onChange={(e) => set("audience", e.target.value)}
            >
              {AUDIENCES.map((a) => (
                <option key={a} value={a}>
                  {AUDIENCE_LABEL[a]}
                </option>
              ))}
            </select>
          </label>
          {needsMonths ? (
            <label
              className="flex flex-col gap-1 text-sm"
              htmlFor={`${id}-months`}
            >
              <span className="font-semibold">
                {v.audience === "recent" ? "Últimos (meses)" : "Há (meses)"}
              </span>
              <input
                id={`${id}-months`}
                inputMode="numeric"
                className={`${inputCls} w-24`}
                value={v.months}
                onChange={(e) => set("months", e.target.value)}
              />
            </label>
          ) : null}
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            disabled={pending}
            onClick={doCount}
            className="h-11 rounded-[10px] bg-[#f1f4f8] px-4 font-semibold text-[#083050]"
          >
            Contar destinatários
          </button>
          <button type="submit" disabled={pending} className={btnPrimary}>
            Guardar rascunho
          </button>
          {editing ? (
            <button
              type="button"
              onClick={() => {
                setEditing(null);
                setV(EMPTY);
              }}
              className="h-11 rounded-[10px] px-4 font-semibold text-[#083050]"
            >
              Cancelar edição
            </button>
          ) : null}
        </div>
        <Note msg={count} testId="campaign-count" />
        <Note msg={msg} testId="campaign-result" />
        {testNote ? (
          <p className="text-muted text-sm">
            Modo de teste: enquanto não houver fornecedor de{" "}
            {v.channel === "sms" ? "SMS" : "email"}, nada sai (fica só no
            registo de envios).
          </p>
        ) : null}
      </form>

      <section aria-labelledby={`${id}-d`} className="flex flex-col gap-3">
        <h3 id={`${id}-d`} className="text-lg font-semibold">
          Rascunhos
        </h3>
        <Note msg={listMsg} testId="campaign-list-result" />
        {drafts.length ? (
          <ul aria-label="Rascunhos" className="flex flex-col gap-2">
            {drafts.map((r) => (
              <li
                key={r.id}
                data-testid="campaign-draft"
                className="shadow-card flex flex-col gap-2 rounded-2xl bg-white p-4 text-sm"
              >
                <div className="flex flex-wrap items-center gap-x-3">
                  <strong>{r.name}</strong>
                  <span className="text-muted">
                    {r.channel === "sms" ? "SMS" : "Email"} ·{" "}
                    {audienceText(r.audience, r.months)}
                  </span>
                </div>
                {confirm?.id === r.id ? (
                  <div className="flex flex-col gap-2 rounded-xl bg-[#fff6e5] p-3">
                    <span>
                      Enviar a <strong>{confirm.n}</strong>{" "}
                      {confirm.n === 1 ? "cliente" : "clientes"}? Não se pode
                      desfazer.
                    </span>
                    <div className="flex gap-2">
                      <button
                        type="button"
                        disabled={pending || confirm.n === 0}
                        onClick={() => doSend(r.id)}
                        className="h-10 rounded-lg bg-[#083050] px-4 font-semibold text-white disabled:opacity-50"
                      >
                        Sim, enviar
                      </button>
                      <button
                        type="button"
                        onClick={() => setConfirm(null)}
                        className="h-10 rounded-lg bg-[#f1f4f8] px-4 font-semibold text-[#083050]"
                      >
                        Não
                      </button>
                    </div>
                  </div>
                ) : (
                  <div className="flex flex-wrap gap-2">
                    <button
                      type="button"
                      disabled={pending}
                      onClick={() => askSend(r)}
                      className="h-10 rounded-lg bg-[#083050] px-4 font-semibold text-white"
                    >
                      Enviar…
                    </button>
                    <button
                      type="button"
                      onClick={() => edit(r)}
                      className="h-10 rounded-lg bg-[#f1f4f8] px-4 font-semibold text-[#083050]"
                    >
                      Editar
                    </button>
                    <button
                      type="button"
                      disabled={pending}
                      onClick={() => remove(r.id)}
                      className="h-10 rounded-lg bg-[#f1f4f8] px-4 font-semibold text-[#9b1c1c]"
                    >
                      Apagar
                    </button>
                  </div>
                )}
              </li>
            ))}
          </ul>
        ) : (
          <p className="text-muted text-sm">Sem rascunhos.</p>
        )}
      </section>

      <section aria-labelledby={`${id}-s`} className="flex flex-col gap-3">
        <h3 id={`${id}-s`} className="text-lg font-semibold">
          Enviadas
        </h3>
        {sent.length ? (
          <ul aria-label="Campanhas enviadas" className="flex flex-col gap-2">
            {sent.map((r) => (
              <li
                key={r.id}
                data-testid="campaign-sent"
                className="shadow-card flex flex-wrap items-center gap-x-3 rounded-2xl bg-white p-4 text-sm"
              >
                <strong>{r.name}</strong>
                <span className="text-muted">
                  {r.channel === "sms" ? "SMS" : "Email"} ·{" "}
                  {audienceText(r.audience, r.months)} ·{" "}
                  {r.sent_at ? dateFmt.format(new Date(r.sent_at)) : ""}
                </span>
                <span>
                  {r.recipients ?? 0}{" "}
                  {r.recipients === 1 ? "cliente" : "clientes"}
                </span>
              </li>
            ))}
          </ul>
        ) : (
          <p className="text-muted text-sm">Ainda não foi enviada nenhuma.</p>
        )}
        <p className="text-muted text-sm">
          O resultado de cada mensagem fica em Mensagens e lembretes → Registo
          de envios.
        </p>
      </section>
    </section>
  );
}
