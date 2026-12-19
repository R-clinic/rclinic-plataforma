"use client";

import { btn, btnPrimary, field } from "./styles";
import { formatDateTime } from "@/lib/time/format";
import { useRouter } from "next/navigation";
import { useEffect, useRef, useState, useTransition } from "react";
import {
  createDocument,
  reviewQuestionnaire,
  uploadAttachment,
} from "@/app/(equipa)/clientes/[id]/clinica/actions";
import {
  reportDraft,
  SESSION_REQUEST_CODES,
  SESSION_REQUEST_DEFAULT,
  sessionRequestDraft,
  UNFIT_DURATIONS,
  unfitnessDraft,
  unfitnessUntil,
  type UnfitDuration,
} from "@/lib/clinical/documents";
import { answerText } from "@/lib/clinical/forms";
import { currentSections } from "@/lib/clinical/sections";
import {
  DOCUMENT_KIND_DISCIPLINE,
  DOCUMENT_KIND_LABEL,
  type ClinicalExtras,
  type ClinicalRecord,
  type DocumentKind,
} from "@/lib/clinical/types";

const day = (d: string) =>
  `${d.slice(8, 10)}/${d.slice(5, 7)}/${d.slice(0, 4)}`;

type Msg = { ok: boolean; text: string } | null;
function Note({ msg, testId }: { msg: Msg; testId?: string }) {
  if (!msg?.text) return null;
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

type Common = {
  clientId: string;
  clientName: string;
  clientSex?: "female" | "male" | null;
  /** Seguros em vigor (para o pedido de sessões). */
  insurances?: { name: string; memberNumber: string | null }[];
  record: ClinicalRecord;
  extras: ClinicalExtras;
  myDisciplines: { id: string; name: string }[];
  disciplineNames: Record<string, string>;
  /** Aberto a partir da marcação: o documento já escolhido (inaptidão a começar em `from`). */
  startDocument?: {
    kind: "unfitness" | "session_request";
    /** Especialidade do documento (a da marcação, se a pessoa a tiver). */
    discipline: string;
    from: string;
  };
};

function DisciplineEpisode({
  myDisciplines,
  record,
  discipline,
  setDiscipline,
  episodeId,
  setEpisodeId,
}: {
  myDisciplines: { id: string; name: string }[];
  record: ClinicalRecord;
  discipline: string;
  setDiscipline: (v: string) => void;
  episodeId: string;
  setEpisodeId: (v: string) => void;
}) {
  return (
    <>
      <label className="flex flex-col gap-1 text-sm font-semibold">
        Especialidade
        <select
          className={field}
          value={discipline}
          disabled={myDisciplines.length < 2}
          onChange={(e) => {
            setDiscipline(e.target.value);
            setEpisodeId("");
          }}
        >
          {myDisciplines.map((d) => (
            <option key={d.id} value={d.id}>
              {d.name}
            </option>
          ))}
        </select>
      </label>
      <label className="flex flex-col gap-1 text-sm font-semibold">
        Acompanhamento
        <select
          className={field}
          value={episodeId}
          onChange={(e) => setEpisodeId(e.target.value)}
        >
          <option value="">— nenhum —</option>
          {record.episodes
            .filter((e) => e.discipline_id === discipline)
            .map((e) => (
              <option key={e.id} value={e.id}>
                {e.title}
                {e.closed_on ? " (alta)" : ""}
              </option>
            ))}
        </select>
      </label>
    </>
  );
}

function Attachments(p: Common & { canWrite: boolean }) {
  const formRef = useRef<HTMLFormElement>(null);
  const [open, setOpen] = useState(false);
  const [discipline, setDiscipline] = useState(p.myDisciplines[0]?.id ?? "");
  const [episodeId, setEpisodeId] = useState("");
  const [msg, setMsg] = useState<Msg>(null);
  const [pending, start] = useTransition();
  return (
    <section
      aria-labelledby="att-title"
      className="shadow-card flex flex-col gap-2 rounded-[22px] bg-white p-5"
    >
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h2 id="att-title" className="text-[15px] font-bold">
          Anexos
        </h2>
        {p.canWrite && !open ? (
          <button type="button" className={btn} onClick={() => setOpen(true)}>
            Acrescentar anexo
          </button>
        ) : null}
      </div>
      {open ? (
        <form
          ref={formRef}
          aria-label="Novo anexo"
          className="flex flex-wrap items-end gap-3 rounded-2xl border border-[#083050]/30 bg-white p-4"
          onSubmit={(e) => {
            e.preventDefault();
            const fd = new FormData(e.currentTarget);
            fd.set("clientId", p.clientId);
            fd.set("disciplineId", discipline);
            fd.set("episodeId", episodeId);
            setMsg(null);
            start(async () => {
              const r = await uploadAttachment(fd);
              setMsg({ ok: r.ok, text: r.message });
              if (r.ok) {
                formRef.current?.reset();
                setOpen(false);
              }
            });
          }}
        >
          <label className="flex min-w-[12rem] flex-1 flex-col gap-1 text-sm font-semibold">
            Título
            <input
              name="title"
              className={field}
              maxLength={120}
              placeholder="Ex.: Ressonância lombar"
            />
          </label>
          <DisciplineEpisode
            {...p}
            discipline={discipline}
            setDiscipline={setDiscipline}
            episodeId={episodeId}
            setEpisodeId={setEpisodeId}
          />
          <label className="flex flex-col gap-1 text-sm font-semibold">
            Ficheiro (PDF, JPEG ou PNG, até 5 MB)
            <input
              name="file"
              type="file"
              accept="application/pdf,image/jpeg,image/png"
              className="text-sm"
            />
          </label>
          <button type="submit" className={btnPrimary} disabled={pending}>
            Guardar anexo
          </button>
          <button type="button" className={btn} onClick={() => setOpen(false)}>
            Cancelar
          </button>
        </form>
      ) : null}
      <Note msg={msg} testId="attachment-result" />
      {p.extras.attachments.length ? (
        <ul aria-label="Anexos" className="flex flex-col gap-2">
          {p.extras.attachments.map((a) => (
            <li
              key={a.id}
              className="shadow-card flex flex-wrap items-center gap-x-4 gap-y-1 rounded-xl bg-white px-4 py-3 text-sm"
            >
              <span className="min-w-0 flex-[1_1_200px]">
                <span className="block font-semibold">{a.title}</span>
                <span className="text-muted block text-xs">
                  {p.disciplineNames[a.discipline_id] ?? a.discipline_id} ·{" "}
                  {a.author} · {formatDateTime(new Date(a.created_at))} ·{" "}
                  {Math.max(1, Math.round(a.size_bytes / 1024))} KB
                </span>
              </span>
              <a
                href={`/clientes/${p.clientId}/clinica/anexo/${a.id}`}
                target="_blank"
                rel="noopener"
                className="font-semibold underline"
              >
                Abrir
              </a>
            </li>
          ))}
        </ul>
      ) : (
        <p className="text-muted text-sm">Sem anexos.</p>
      )}
    </section>
  );
}

function Questionnaires(p: Common & { canWrite: boolean }) {
  const [msg, setMsg] = useState<Msg>(null);
  const [pending, start] = useTransition();
  const [episodes, setEpisodes] = useState<Record<string, string>>({});
  const mine = new Set(p.myDisciplines.map((d) => d.id));
  if (!p.extras.questionnaires.length) return null;
  return (
    <section
      aria-labelledby="q-title"
      className="shadow-card flex flex-col gap-2 rounded-[22px] bg-white p-5"
    >
      <h2 id="q-title" className="text-[15px] font-bold">
        Questionários preenchidos pelo utente
      </h2>
      <Note msg={msg} testId="questionnaire-result" />
      <ul aria-label="Questionários" className="flex flex-col gap-2">
        {p.extras.questionnaires.map((q) => (
          <li
            key={q.id}
            className="shadow-card flex flex-col gap-2 rounded-xl bg-white p-4 text-sm"
          >
            <div className="flex flex-wrap items-baseline justify-between gap-2">
              <span className="font-semibold">{q.template_name}</span>
              <span className="text-muted text-xs">
                Consulta de {formatDateTime(new Date(q.appointment_at))} ·
                respondido a {formatDateTime(new Date(q.submitted_at))}
              </span>
            </div>
            <dl className="grid grid-cols-1 gap-2 sm:grid-cols-2">
              {q.fields
                .filter((f) => q.answers[f.id] !== undefined)
                .map((f) => (
                  <div key={f.id}>
                    <dt className="text-muted text-xs">{f.label}</dt>
                    <dd className="whitespace-pre-wrap">
                      {answerText(q.answers[f.id], f.unit)}
                    </dd>
                  </div>
                ))}
            </dl>
            {q.reviewed_at ? (
              <p className="text-muted text-xs">
                Passado para a ficha por {q.reviewer} a{" "}
                {formatDateTime(new Date(q.reviewed_at))}.
              </p>
            ) : p.canWrite && mine.has(q.discipline_id) ? (
              <div className="flex flex-wrap items-end gap-2">
                <label className="flex flex-col gap-1 text-xs font-semibold">
                  Acompanhamento
                  <select
                    className={field}
                    value={episodes[q.id] ?? ""}
                    onChange={(e) =>
                      setEpisodes((s) => ({ ...s, [q.id]: e.target.value }))
                    }
                  >
                    <option value="">— nenhum —</option>
                    {p.record.episodes
                      .filter(
                        (e) =>
                          e.discipline_id === q.discipline_id && !e.closed_on,
                      )
                      .map((e) => (
                        <option key={e.id} value={e.id}>
                          {e.title}
                        </option>
                      ))}
                  </select>
                </label>
                <button
                  type="button"
                  className={btnPrimary}
                  disabled={pending}
                  onClick={() => {
                    setMsg(null);
                    start(async () => {
                      const r = await reviewQuestionnaire(
                        q.id,
                        episodes[q.id] || null,
                      );
                      setMsg({ ok: r.ok, text: r.message });
                    });
                  }}
                >
                  Revi — passar para a ficha
                </button>
              </div>
            ) : null}
          </li>
        ))}
      </ul>
    </section>
  );
}

function Documents(p: Common & { canWrite: boolean }) {
  const router = useRouter();
  // Tipos que esta pessoa pode emitir (o pedido de sessões só na Fisioterapia).
  const kinds = (Object.keys(DOCUMENT_KIND_LABEL) as DocumentKind[]).filter(
    (k) => {
      const only = DOCUMENT_KIND_DISCIPLINE[k];
      return !only || p.myDisciplines.some((d) => d.id === only);
    },
  );
  const startDoc =
    p.canWrite && p.startDocument && kinds.includes(p.startDocument.kind)
      ? p.startDocument
      : undefined;
  const firstKind: DocumentKind = startDoc?.kind ?? "report";
  const [open, setOpen] = useState(Boolean(startDoc));
  const [kind, setKind] = useState<DocumentKind>(firstKind);
  const [discipline, setDiscipline] = useState(
    DOCUMENT_KIND_DISCIPLINE[firstKind] ??
      (startDoc && p.myDisciplines.some((d) => d.id === startDoc.discipline)
        ? startDoc.discipline
        : p.myDisciplines[0]?.id) ??
      "",
  );
  const [episodeId, setEpisodeId] = useState("");
  const [title, setTitle] = useState(DOCUMENT_KIND_LABEL[firstKind]);
  const [from, setFrom] = useState(
    startDoc?.kind === "unfitness" ? startDoc.from : "",
  );
  // Pedido de sessões: null = segue o plano/diagnóstico atual da ficha.
  const [sessions, setSessions] = useState<string | null>(null);
  const [reason, setReason] = useState<string | null>(null);
  // Seguro no pedido de sessões: índice em p.insurances, "" = nenhum (por omissão o 1.º).
  const [insuranceIdx, setInsuranceIdx] = useState(
    p.insurances?.length ? "0" : "",
  );
  const insurance =
    insuranceIdx === "" ? null : (p.insurances?.[Number(insuranceIdx)] ?? null);
  const [to, setTo] = useState("");
  const [duration, setDuration] = useState<UnfitDuration | "">("");
  const [activity, setActivity] = useState("");
  const [body, setBody] = useState("");
  // Inaptidão e pedido de sessões: o texto escreve-se sozinho até a pessoa o mudar à mão.
  const [edited, setEdited] = useState(false);
  const [msg, setMsg] = useState<Msg>(null);
  const [pending, start] = useTransition();
  const formRef = useRef<HTMLFormElement>(null);
  const dName = p.disciplineNames[discipline] ?? "";
  const automatic = kind === "unfitness" || kind === "session_request";
  const current = currentSections(
    p.record.entries.filter((e) => e.discipline_id === discipline),
    discipline,
    episodeId || null,
  );
  const sessionsValue =
    sessions ?? String(current?.plan_sessions || SESSION_REQUEST_DEFAULT);
  const reasonValue = reason ?? current?.diagnosis_primary ?? "";
  const text =
    automatic && !edited
      ? kind === "unfitness"
        ? unfitnessDraft({
            clientName: p.clientName,
            disciplineName: dName,
            from,
            to,
            activity,
          })
        : sessionRequestDraft({
            clientName: p.clientName,
            clientSex: p.clientSex,
            sessions: Number(sessionsValue) || SESSION_REQUEST_DEFAULT,
            reason: reasonValue,
            insurance,
          })
      : body;

  useEffect(() => {
    if (startDoc)
      formRef.current?.scrollIntoView({ block: "start", behavior: "smooth" });
  }, [startDoc]);

  function pickDuration(d: UnfitDuration) {
    setDuration(d);
    if (from) setTo(unfitnessUntil(from, d));
  }

  function draft() {
    setEdited(true);
    setBody(
      reportDraft(
        p.record.episodes.find((e) => e.id === episodeId),
        p.record.entries.filter((e) => e.discipline_id === discipline),
        dName,
      ),
    );
  }

  return (
    <section
      aria-labelledby="doc-title"
      className="shadow-card flex flex-col gap-2 rounded-[22px] bg-white p-5"
    >
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h2 id="doc-title" className="text-[15px] font-bold">
          Documentos
        </h2>
        {p.canWrite && !open ? (
          <button type="button" className={btn} onClick={() => setOpen(true)}>
            Novo documento
          </button>
        ) : null}
      </div>
      {open ? (
        <form
          ref={formRef}
          aria-label="Novo documento"
          className="flex flex-col gap-3 rounded-2xl border border-[#083050]/30 bg-white p-4"
          onSubmit={(e) => {
            e.preventDefault();
            setMsg(null);
            start(async () => {
              const r = await createDocument({
                clientId: p.clientId,
                episodeId: episodeId || null,
                disciplineId: discipline,
                kind,
                title,
                body: text,
                periodFrom: from,
                periodTo: to,
              });
              if (r.ok)
                router.push(
                  `/clientes/${p.clientId}/clinica/documento/${r.id}`,
                );
              else setMsg({ ok: false, text: r.message });
            });
          }}
        >
          <div className="flex flex-wrap items-end gap-3">
            <label className="flex flex-col gap-1 text-sm font-semibold">
              Tipo
              <select
                className={field}
                value={kind}
                onChange={(e) => {
                  const k = e.target.value as DocumentKind;
                  setKind(k);
                  setTitle(DOCUMENT_KIND_LABEL[k]);
                  setBody("");
                  setEdited(false);
                  const only = DOCUMENT_KIND_DISCIPLINE[k];
                  if (only && only !== discipline) {
                    setDiscipline(only);
                    setEpisodeId("");
                  }
                }}
              >
                {kinds.map((k) => (
                  <option key={k} value={k}>
                    {DOCUMENT_KIND_LABEL[k]}
                  </option>
                ))}
              </select>
            </label>
            <DisciplineEpisode
              {...p}
              myDisciplines={
                DOCUMENT_KIND_DISCIPLINE[kind]
                  ? p.myDisciplines.filter(
                      (d) => d.id === DOCUMENT_KIND_DISCIPLINE[kind],
                    )
                  : p.myDisciplines
              }
              discipline={discipline}
              setDiscipline={setDiscipline}
              episodeId={episodeId}
              setEpisodeId={setEpisodeId}
            />
          </div>
          {kind === "unfitness" ? (
            <div className="flex flex-wrap items-end gap-3">
              <label className="flex flex-col gap-1 text-sm font-semibold">
                De
                <input
                  type="date"
                  className={field}
                  value={from}
                  onChange={(e) => {
                    const v = e.target.value;
                    setFrom(v);
                    if (v && duration) setTo(unfitnessUntil(v, duration));
                  }}
                />
              </label>
              <div
                role="radiogroup"
                aria-label="Duração"
                className="flex flex-wrap gap-1.5"
              >
                {UNFIT_DURATIONS.map((d) => (
                  <button
                    key={d.key}
                    type="button"
                    role="radio"
                    aria-checked={duration === d.key}
                    disabled={!from}
                    onClick={() => pickDuration(d.key)}
                    className={`min-h-11 rounded-xl px-3 text-sm font-semibold ${
                      duration === d.key
                        ? "bg-[#083050] text-white"
                        : "bg-[#f1f4f8] text-[#083050]"
                    }`}
                  >
                    {d.label}
                  </button>
                ))}
              </div>
              <label className="flex flex-col gap-1 text-sm font-semibold">
                Até
                <input
                  type="date"
                  className={field}
                  value={to}
                  onChange={(e) => {
                    setTo(e.target.value);
                    setDuration("");
                  }}
                />
              </label>
              <label className="flex min-w-[14rem] flex-1 flex-col gap-1 text-sm font-semibold">
                Atividade a suspender
                <input
                  className={field}
                  placeholder="Ex.: educação física"
                  value={activity}
                  onChange={(e) => setActivity(e.target.value)}
                />
              </label>
            </div>
          ) : null}
          {kind === "session_request" ? (
            <div className="flex flex-col gap-3">
              <div className="flex flex-wrap items-end gap-3">
                <label className="flex flex-col gap-1 text-sm font-semibold">
                  N.º de sessões
                  <input
                    type="number"
                    inputMode="numeric"
                    min={1}
                    max={99}
                    className={`${field} w-28`}
                    value={sessionsValue}
                    onChange={(e) => setSessions(e.target.value)}
                  />
                </label>
                <label className="flex min-w-[14rem] flex-1 flex-col gap-1 text-sm font-semibold">
                  Sintomatologia referente a
                  <input
                    className={field}
                    placeholder="Ex.: um hallux valgus"
                    value={reasonValue}
                    onChange={(e) => setReason(e.target.value)}
                  />
                </label>
              </div>
              {p.insurances?.length ? (
                <label className="flex flex-col gap-1 text-sm font-semibold">
                  Seguro ou subsistema
                  <select
                    className={field}
                    value={insuranceIdx}
                    onChange={(e) => setInsuranceIdx(e.target.value)}
                  >
                    <option value="">Nenhum (não pôr no pedido)</option>
                    {p.insurances.map((i, n) => (
                      <option key={n} value={String(n)}>
                        {i.name}
                        {i.memberNumber ? ` — n.º ${i.memberNumber}` : ""}
                      </option>
                    ))}
                  </select>
                </label>
              ) : null}
              <div className="text-sm">
                <p className="font-semibold">Códigos (vão sempre no pedido)</p>
                <ul
                  aria-label="Códigos"
                  className="mt-1 flex flex-col gap-0.5 text-[#33475a]"
                >
                  {SESSION_REQUEST_CODES.map((c) => (
                    <li key={c.code}>
                      <span className="font-semibold tabular-nums">
                        {c.code}
                      </span>{" "}
                      — {c.label}
                    </li>
                  ))}
                </ul>
              </div>
            </div>
          ) : null}
          <label className="flex flex-col gap-1 text-sm font-semibold">
            Título
            <input
              className={field}
              maxLength={120}
              value={title}
              onChange={(e) => setTitle(e.target.value)}
            />
          </label>
          <div className="flex flex-col gap-1 text-sm">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <label htmlFor="doc-body" className="font-semibold">
                Texto
              </label>
              {automatic ? (
                edited ? (
                  <button
                    type="button"
                    className={btn}
                    onClick={() => setEdited(false)}
                  >
                    Repor o texto automático
                  </button>
                ) : null
              ) : (
                <button type="button" className={btn} onClick={draft}>
                  Preencher com um rascunho
                </button>
              )}
            </div>
            <textarea
              id="doc-body"
              rows={10}
              maxLength={20000}
              className="rounded-xl border-0 bg-[#f6f5f1] p-3 shadow-[inset_0_0_0_1px_#e6e2d9]"
              value={text}
              onChange={(e) => {
                setEdited(true);
                setBody(e.target.value);
              }}
            />
            {kind === "unfitness" ? (
              <span className="text-muted text-xs">
                Texto de exemplo: confirma-o com o jurista antes de usar com
                utentes reais (dúvida legal n.º 27).
              </span>
            ) : null}
          </div>
          <Note msg={msg} />
          <div className="flex gap-2">
            <button type="submit" className={btnPrimary} disabled={pending}>
              Emitir e imprimir
            </button>
            <button
              type="button"
              className={btn}
              onClick={() => setOpen(false)}
            >
              Cancelar
            </button>
          </div>
          <p className="text-muted text-xs">
            Depois de emitido, o documento não se altera (fica guardado tal como
            foi entregue).
          </p>
        </form>
      ) : null}
      {p.extras.documents.length ? (
        <ul aria-label="Documentos" className="flex flex-col gap-2">
          {p.extras.documents.map((d) => (
            <li
              key={d.id}
              className="shadow-card flex flex-wrap items-center gap-x-4 gap-y-1 rounded-xl bg-white px-4 py-3 text-sm"
            >
              <span className="min-w-0 flex-[1_1_200px]">
                <span className="block font-semibold">{d.title}</span>
                <span className="text-muted block text-xs">
                  {p.disciplineNames[d.discipline_id] ?? d.discipline_id} ·{" "}
                  {d.author} · {formatDateTime(new Date(d.created_at))}
                  {d.period_from && d.period_to
                    ? ` · ${day(d.period_from)} a ${day(d.period_to)}`
                    : ""}
                </span>
              </span>
              <a
                href={`/clientes/${p.clientId}/clinica/documento/${d.id}`}
                className="font-semibold underline"
              >
                Ver / imprimir
              </a>
            </li>
          ))}
        </ul>
      ) : (
        <p className="text-muted text-sm">Sem documentos.</p>
      )}
    </section>
  );
}

/** 6B: anexos, questionários do portal e documentos da ficha clínica. */
export function ClinicalExtrasView(p: Common) {
  const canWrite = p.record.can_write && p.myDisciplines.length > 0;
  return (
    <div className="flex flex-col gap-4">
      <Questionnaires {...p} canWrite={canWrite} />
      <Attachments {...p} canWrite={canWrite} />
      <Documents {...p} canWrite={canWrite} />
    </div>
  );
}
