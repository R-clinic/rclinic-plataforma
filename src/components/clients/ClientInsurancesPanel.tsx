"use client";

import Link from "next/link";
import { useId, useState } from "react";
import {
  addClientCredential,
  addClientInsurance,
  endClientCredential,
  endClientInsurance,
} from "@/app/(equipa)/clientes/actions";
import {
  btnPrimary,
  btnSecondary,
  inputCls,
  SaveMessage,
  useSave,
} from "@/components/settings/useSave";
import type {
  ClientCredential,
  ClientInsurance,
} from "@/lib/insurance/insurance";
import { formatDateKey } from "@/lib/time/format";

/** Credencial nova de um seguro: n.º, data, sessões e os códigos dos atos. */
function CredentialForm({
  clientId,
  insuranceId,
  actCodes,
  onDone,
}: {
  clientId: string;
  insuranceId: string;
  actCodes: { code: string; label: string }[];
  onDone: () => void;
}) {
  const [number, setNumber] = useState("");
  const [issuedOn, setIssuedOn] = useState("");
  const [sessions, setSessions] = useState("");
  const [codes, setCodes] = useState<string[]>([]);
  const { msg, pending, run } = useSave();
  return (
    <form
      aria-label="Nova credencial"
      className="flex flex-col gap-3 rounded-xl bg-[#f6f5f1] p-4 text-sm"
      onSubmit={(e) => {
        e.preventDefault();
        run(async () => {
          const r = await addClientCredential(clientId, {
            insuranceId,
            number,
            issuedOn,
            sessions,
            codes,
          });
          if (r.ok) onDone();
          return r;
        });
      }}
    >
      <div className="flex flex-wrap items-end gap-3">
        <label className="flex min-w-[9rem] flex-1 flex-col gap-1 font-semibold">
          N.º da credencial
          <input
            className={inputCls}
            maxLength={40}
            value={number}
            onChange={(e) => setNumber(e.target.value)}
          />
        </label>
        <label className="flex flex-col gap-1 font-semibold">
          Data
          <input
            type="date"
            className={inputCls}
            value={issuedOn}
            onChange={(e) => setIssuedOn(e.target.value)}
          />
        </label>
        <label className="flex w-28 flex-col gap-1 font-semibold">
          Sessões
          <input
            className={inputCls}
            inputMode="numeric"
            value={sessions}
            onChange={(e) => setSessions(e.target.value)}
          />
        </label>
      </div>
      <fieldset className="flex flex-col gap-1">
        <legend className="mb-1 font-semibold">Códigos da credencial</legend>
        {actCodes.length ? (
          actCodes.map((c) => (
            <label key={c.code} className="flex items-center gap-2">
              <input
                type="checkbox"
                checked={codes.includes(c.code)}
                onChange={(e) =>
                  setCodes((cs) =>
                    e.target.checked
                      ? [...cs, c.code]
                      : cs.filter((x) => x !== c.code),
                  )
                }
              />
              <span className="tabular-nums">{c.code}</span> — {c.label}
            </label>
          ))
        ) : (
          <p>
            Ainda não há códigos: acrescenta-os em Definições → Seguros e
            subsistemas.
          </p>
        )}
      </fieldset>
      <div className="flex flex-wrap gap-2">
        <button type="submit" className={btnPrimary} disabled={pending}>
          Guardar credencial
        </button>
        <button type="button" className={btnSecondary} onClick={onDone}>
          Cancelar
        </button>
      </div>
      <SaveMessage msg={msg} testId="credential-result" />
    </form>
  );
}

/** Seguros e subsistemas na ficha do cliente (resumo), com as credenciais. */
export function ClientInsurancesPanel({
  clientId,
  insurances,
  insurers,
  credentials = [],
  actCodes = [],
  today,
  canManage,
  canReimburse,
}: {
  clientId: string;
  insurances: ClientInsurance[];
  insurers: { id: string; name: string }[];
  credentials?: ClientCredential[];
  actCodes?: { code: string; label: string }[];
  today: string;
  canManage: boolean;
  canReimburse: boolean;
}) {
  const [credFor, setCredFor] = useState<string | null>(null);
  const uid = useId();
  const [adding, setAdding] = useState(false);
  const [insurerId, setInsurerId] = useState("");
  const [member, setMember] = useState("");
  const [until, setUntil] = useState("");
  const { msg, pending, run } = useSave();
  const active = insurances.filter((i) => i.isActive);
  const past = insurances.filter((i) => !i.isActive);

  if (!active.length && !past.length && !canManage) return null;

  return (
    <section
      aria-labelledby={`${uid}ins-title`}
      className="shadow-card flex flex-col gap-3 rounded-2xl bg-white p-5"
    >
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h2 id={`${uid}ins-title`} className="text-[15px] font-bold">
          Seguros e subsistemas
        </h2>
        <div className="flex flex-wrap gap-2">
          {canReimburse ? (
            <Link
              href={`/clientes/${clientId}/reembolso`}
              className="flex h-10 items-center rounded-[10px] bg-[#f1f4f8] px-3 text-sm font-semibold text-[#083050]"
            >
              Declaração para reembolso
            </Link>
          ) : null}
          {canManage && !adding ? (
            <button
              type="button"
              className={btnSecondary}
              onClick={() => setAdding(true)}
            >
              Acrescentar seguro
            </button>
          ) : null}
        </div>
      </div>

      {active.length ? (
        <ul className="flex flex-col divide-y divide-[#ece9e2] text-sm">
          {active.map((i) => {
            const expired = i.validUntil !== null && i.validUntil < today;
            return (
              <li
                key={i.id}
                aria-label={i.insurerName}
                className="flex flex-col gap-2 py-2"
              >
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span>
                    <span className="font-semibold">{i.insurerName}</span>
                    {i.memberNumber ? ` · N.º ${i.memberNumber}` : ""}
                    {i.validUntil ? (
                      <span
                        className={expired ? "text-[#8a1c1c]" : "text-muted"}
                      >
                        {" "}
                        · {expired ? "Caducou a" : "Válido até"}{" "}
                        {formatDateKey(i.validUntil)}
                      </span>
                    ) : null}
                  </span>
                  {canManage ? (
                    <span className="flex flex-wrap gap-2">
                      <button
                        type="button"
                        className={btnSecondary}
                        onClick={() => setCredFor(i.id)}
                      >
                        Acrescentar credencial
                      </button>
                      <button
                        type="button"
                        className={btnSecondary}
                        disabled={pending}
                        onClick={() => run(() => endClientInsurance(i.id))}
                      >
                        Já não tem
                      </button>
                    </span>
                  ) : null}
                </div>
                {credentials
                  .filter((c) => c.insuranceId === i.id && c.isActive)
                  .map((c) => (
                    <div
                      key={c.id}
                      data-testid="credential"
                      className="flex flex-wrap items-center justify-between gap-2 rounded-xl bg-[#f6f5f1] px-3 py-2"
                    >
                      <span>
                        Credencial
                        {c.number ? ` n.º ${c.number}` : ""}
                        {c.issuedOn ? ` de ${formatDateKey(c.issuedOn)}` : ""}
                        {c.sessions ? ` · ${c.sessions} sessões` : ""}
                        <span className="block text-xs text-[#5b6b7a]">
                          {c.codes
                            .map((x) => `${x.code} ${x.label}`.trim())
                            .join(" · ")}
                        </span>
                      </span>
                      {canManage ? (
                        <button
                          type="button"
                          className={btnSecondary}
                          disabled={pending}
                          onClick={() => run(() => endClientCredential(c.id))}
                        >
                          Terminar credencial
                        </button>
                      ) : null}
                    </div>
                  ))}
                {credFor === i.id ? (
                  <CredentialForm
                    clientId={clientId}
                    insuranceId={i.id}
                    actCodes={actCodes}
                    onDone={() => setCredFor(null)}
                  />
                ) : null}
              </li>
            );
          })}
        </ul>
      ) : (
        <p className="text-muted text-sm">Sem seguro nem subsistema.</p>
      )}

      {past.length ? (
        <p className="text-muted text-xs">
          Antes: {past.map((i) => i.insurerName).join(", ")}
        </p>
      ) : null}

      {adding ? (
        insurers.length ? (
          <form
            className="flex flex-col gap-3 rounded-xl bg-[#f6f5f1] p-4"
            onSubmit={(e) => {
              e.preventDefault();
              run(async () => {
                const r = await addClientInsurance(clientId, {
                  insurerId,
                  memberNumber: member,
                  validUntil: until,
                });
                if (r.ok) {
                  setAdding(false);
                  setInsurerId("");
                  setMember("");
                  setUntil("");
                }
                return r;
              });
            }}
          >
            <div className="flex flex-wrap items-end gap-3 text-sm">
              <label className="flex min-w-[12rem] flex-1 flex-col gap-1 font-semibold">
                Seguro ou subsistema
                <select
                  className={inputCls}
                  value={insurerId}
                  onChange={(e) => setInsurerId(e.target.value)}
                  required
                >
                  <option value="">Escolher…</option>
                  {insurers.map((i) => (
                    <option key={i.id} value={i.id}>
                      {i.name}
                    </option>
                  ))}
                </select>
              </label>
              <label className="flex min-w-[10rem] flex-1 flex-col gap-1 font-semibold">
                N.º de beneficiário
                <input
                  className={inputCls}
                  maxLength={40}
                  value={member}
                  onChange={(e) => setMember(e.target.value)}
                />
              </label>
              <label className="flex flex-col gap-1 font-semibold">
                Válido até (opcional)
                <input
                  type="date"
                  className={inputCls}
                  value={until}
                  onChange={(e) => setUntil(e.target.value)}
                />
              </label>
            </div>
            <div className="flex flex-wrap gap-2">
              <button type="submit" className={btnPrimary} disabled={pending}>
                Guardar seguro
              </button>
              <button
                type="button"
                className={btnSecondary}
                onClick={() => setAdding(false)}
              >
                Cancelar
              </button>
            </div>
          </form>
        ) : (
          <p className="rounded-xl bg-[#fbf6ec] p-3 text-sm">
            Ainda não há seguros na lista. Acrescenta-os em Definições → Seguros
            e subsistemas.
          </p>
        )
      ) : null}
      <SaveMessage msg={msg} testId="insurance-result" />
    </section>
  );
}
