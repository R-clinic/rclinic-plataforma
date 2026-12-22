"use client";

import { useId, useState } from "react";
import {
  cancelEnrollment,
  cancelSession,
  enroll,
  setAttendance,
  updateSession,
  waitlistAccept,
  waitlistAdd,
  waitlistCancel,
} from "@/app/(equipa)/aulas/actions";
import type { ClientHit } from "@/app/(equipa)/agenda/actions";
import { ClientPicker } from "@/components/agenda/ClientPicker";
import {
  btnPrimary,
  btnSecondary,
  inputCls,
  SaveMessage,
  useSave,
} from "@/components/settings/useSave";
import {
  isActiveStatus,
  KIND_LABEL,
  STATUS_LABEL,
  type EnrollmentKind,
} from "@/lib/pilates/labels";
import type { SessionDetail } from "@/lib/pilates/queries";
import { formatTime } from "@/lib/time/lisbon";

const pill = "rounded-full px-2 py-0.5 text-xs font-semibold";

export function SessionPanel({
  session: s,
  instructors,
  canManage,
  canCreateClient,
  started,
}: {
  session: SessionDetail;
  instructors: { id: string; name: string }[];
  canManage: boolean;
  canCreateClient: boolean;
  started: boolean;
}) {
  const { msg, pending, run } = useSave();
  const [client, setClient] = useState<ClientHit | null>(null);
  const [kind, setKind] = useState<EnrollmentKind>("single");
  const [force, setForce] = useState(false);
  const [capacity, setCapacity] = useState(String(s.capacity));
  const [staff, setStaff] = useState(s.staffId);
  const [reason, setReason] = useState("");
  const uid = useId();

  const active = s.enrollments.filter((e) => isActiveStatus(e.status));
  const past = s.enrollments.filter((e) => !isActiveStatus(e.status));
  const full = active.length >= s.capacity;

  return (
    <div className="flex flex-col gap-6">
      <SaveMessage msg={msg} testId="session-result" />

      <section aria-labelledby={`${uid}-in`} className="flex flex-col gap-2">
        <h3 id={`${uid}-in`} className="font-semibold">
          Inscritos ({active.length}/{s.capacity})
        </h3>
        {active.length === 0 && (
          <p className="text-muted text-sm">Ainda ninguém.</p>
        )}
        <ul className="flex flex-col gap-2" aria-label="Inscritos">
          {active.map((e) => (
            <li
              key={e.id}
              className="shadow-card flex flex-wrap items-center justify-between gap-2 rounded-xl bg-white p-3"
            >
              <span className="flex min-w-0 flex-col">
                <span className="font-semibold">{e.clientName}</span>
                <span className="flex flex-wrap gap-1.5 text-xs">
                  <span className={`${pill} bg-[#f3f0ea] text-[#33475a]`}>
                    {KIND_LABEL[e.kind]}
                  </span>
                  {e.status === "booked" && e.confirmedAt && (
                    <span
                      className={`${pill} bg-[#e8f4ee] text-[#1f5139]`}
                      data-testid="enrollment-confirmed"
                      title="Confirmou pelo link do lembrete"
                    >
                      Confirmou
                    </span>
                  )}
                  {e.status !== "booked" && (
                    <span
                      className={`${pill} ${e.status === "attended" ? "bg-[#e8f4ee] text-[#1f5139]" : "bg-[#fdecec] text-[#8a1c1c]"}`}
                    >
                      {STATUS_LABEL[e.status]}
                    </span>
                  )}
                </span>
              </span>
              {!s.cancelled && (
                <span className="flex flex-wrap gap-2">
                  {started && (
                    <>
                      <button
                        type="button"
                        disabled={pending}
                        className={btnSecondary}
                        aria-pressed={e.status === "attended"}
                        onClick={() =>
                          run(() =>
                            setAttendance(
                              e.id,
                              e.status === "attended" ? "booked" : "attended",
                            ),
                          )
                        }
                      >
                        Veio
                      </button>
                      <button
                        type="button"
                        disabled={pending}
                        className={btnSecondary}
                        aria-pressed={e.status === "no_show"}
                        onClick={() =>
                          run(() =>
                            setAttendance(
                              e.id,
                              e.status === "no_show" ? "booked" : "no_show",
                            ),
                          )
                        }
                      >
                        Faltou
                      </button>
                    </>
                  )}
                  {e.status === "booked" && (
                    <button
                      type="button"
                      disabled={pending}
                      className={btnSecondary}
                      onClick={() => {
                        if (confirm(`Desmarcar ${e.clientName} desta aula?`))
                          run(() => cancelEnrollment(e.id, force));
                      }}
                    >
                      Desmarcar
                    </button>
                  )}
                </span>
              )}
            </li>
          ))}
        </ul>
        {canManage &&
          !s.cancelled &&
          active.some((e) => e.status === "booked") && (
            <label className="flex items-center gap-2 text-sm">
              <input
                type="checkbox"
                className="size-5"
                checked={force}
                onChange={(e) => setForce(e.target.checked)}
              />
              Desmarcar como “a tempo” mesmo com menos de 24 h (ex.:
              justificação)
            </label>
          )}
        {past.length > 0 && (
          <details className="text-sm">
            <summary className="cursor-pointer font-semibold">
              Desmarcações ({past.length})
            </summary>
            <ul className="mt-2 flex flex-col gap-1">
              {past.map((e) => (
                <li key={e.id}>
                  {e.clientName} — {KIND_LABEL[e.kind]},{" "}
                  {STATUS_LABEL[e.status].toLowerCase()}
                </li>
              ))}
            </ul>
          </details>
        )}
      </section>

      {!s.cancelled && (
        <section
          aria-labelledby={`${uid}-add`}
          className="flex flex-col gap-3 rounded-xl bg-[#f6f5f1] p-4"
        >
          <h3 id={`${uid}-add`} className="font-semibold">
            {full ? "Aula cheia — lista de espera" : "Juntar aluno"}
          </h3>
          <ClientPicker
            value={client}
            onChange={setClient}
            canCreate={canCreateClient}
          />
          {!full && (
            <div
              role="group"
              aria-label="Tipo de inscrição"
              className="flex flex-wrap gap-3 text-sm"
            >
              {(["single", "makeup", "trial"] as const).map((k) => (
                <label key={k} className="flex items-center gap-2">
                  <input
                    type="radio"
                    name={`${uid}-kind`}
                    checked={kind === k}
                    onChange={() => setKind(k)}
                  />
                  {KIND_LABEL[k]}
                </label>
              ))}
            </div>
          )}
          <div className="flex flex-wrap gap-2">
            {!full && (
              <button
                type="button"
                disabled={!client || pending}
                className={btnPrimary}
                onClick={() =>
                  client &&
                  run(async () => {
                    const r = await enroll(s.id, client.id, kind);
                    if (r.ok) setClient(null);
                    return r;
                  })
                }
              >
                Inscrever
              </button>
            )}
            <button
              type="button"
              disabled={!client || pending}
              className={full ? btnPrimary : btnSecondary}
              onClick={() =>
                client &&
                run(async () => {
                  const r = await waitlistAdd(client.id, { sessionId: s.id });
                  if (r.ok) setClient(null);
                  return r;
                })
              }
            >
              Pôr na lista de espera
            </button>
          </div>
        </section>
      )}

      {s.waitlist.length > 0 && (
        <section aria-labelledby={`${uid}-wl`} className="flex flex-col gap-2">
          <h3 id={`${uid}-wl`} className="font-semibold">
            Lista de espera
          </h3>
          <ol className="flex flex-col gap-2" aria-label="Lista de espera">
            {s.waitlist.map((w) => (
              <li
                key={w.id}
                className="shadow-card flex flex-wrap items-center justify-between gap-2 rounded-xl bg-white p-3"
              >
                <span>
                  <span className="font-semibold">{w.clientName}</span>{" "}
                  {w.status === "offered" ? (
                    <span className={`${pill} bg-[#fff4dd] text-[#6b4b12]`}>
                      Vaga oferecida até{" "}
                      {formatTime(new Date(w.offerExpiresAt!))} — liga-lhe
                    </span>
                  ) : (
                    <span className={`${pill} bg-[#f3f0ea] text-[#33475a]`}>
                      À espera
                    </span>
                  )}
                </span>
                <span className="flex gap-2">
                  {canManage && (
                    <button
                      type="button"
                      disabled={pending}
                      className={btnSecondary}
                      onClick={() => run(() => waitlistAccept(w.id))}
                    >
                      Aceitar vaga
                    </button>
                  )}
                  <button
                    type="button"
                    disabled={pending}
                    className={btnSecondary}
                    onClick={() => run(() => waitlistCancel(w.id))}
                  >
                    Tirar da lista
                  </button>
                </span>
              </li>
            ))}
          </ol>
        </section>
      )}

      {canManage && !s.cancelled && (
        <details className="rounded-xl border border-[#ece9e2] p-4">
          <summary className="cursor-pointer font-semibold">
            Alterar ou cancelar esta aula
          </summary>
          <div className="mt-3 flex flex-col gap-4">
            <div className="flex flex-wrap items-end gap-3 text-sm">
              <label className="flex flex-col gap-1">
                Lotação (máx. {s.roomCapacity})
                <input
                  inputMode="numeric"
                  className={`${inputCls} w-24`}
                  value={capacity}
                  onChange={(e) => setCapacity(e.target.value)}
                />
              </label>
              <label className="flex flex-col gap-1">
                Instrutor
                <select
                  className={inputCls}
                  value={staff}
                  onChange={(e) => setStaff(e.target.value)}
                >
                  {instructors.map((i) => (
                    <option key={i.id} value={i.id}>
                      {i.name}
                    </option>
                  ))}
                </select>
              </label>
              <button
                type="button"
                disabled={pending}
                className={btnSecondary}
                onClick={() =>
                  run(() => updateSession(s.id, Number(capacity), staff))
                }
              >
                Guardar
              </button>
            </div>
            <div className="flex flex-wrap items-end gap-3 text-sm">
              <label className="flex min-w-[14rem] flex-1 flex-col gap-1">
                Motivo do cancelamento
                <input
                  className={inputCls}
                  maxLength={200}
                  value={reason}
                  placeholder="Ex.: instrutora doente"
                  onChange={(e) => setReason(e.target.value)}
                />
              </label>
              <button
                type="button"
                disabled={pending}
                className="h-10 rounded-xl border border-[#8a1c1c] bg-white px-3 text-sm font-semibold text-[#8a1c1c] disabled:opacity-60"
                onClick={() => {
                  if (
                    confirm(
                      "Cancelar esta aula? Os inscritos ficam com uma reposição.",
                    )
                  )
                    run(() => cancelSession(s.id, reason));
                }}
              >
                Cancelar aula
              </button>
            </div>
          </div>
        </details>
      )}
    </div>
  );
}
