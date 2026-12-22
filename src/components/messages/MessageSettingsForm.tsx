"use client";

import Link from "next/link";
import { useId, useState, useSyncExternalStore } from "react";
import { saveMessageSettings } from "@/app/(equipa)/definicoes/mensagens/actions";
import type { MessageSettingsInput } from "@/lib/messages/labels";
import {
  btnPrimary,
  inputCls,
  SaveMessage,
  useSave,
} from "@/components/settings/useSave";
import { TimeInput } from "@/components/ui/TimeInput";

function Check({
  checked,
  onChange,
  label,
  help,
}: {
  checked: boolean;
  onChange: (v: boolean) => void;
  label: string;
  help?: string;
}) {
  return (
    <label className="flex items-start gap-3">
      <input
        type="checkbox"
        className="mt-1 size-5"
        checked={checked}
        onChange={(e) => onChange(e.target.checked)}
      />
      <span>
        <span className="block font-semibold">{label}</span>
        {help ? <span className="text-muted text-sm">{help}</span> : null}
      </span>
    </label>
  );
}

type Option = { id: string; name: string };

/** Lista de caixas: marcada = envia lembretes; desmarcada = fica na lista "sem lembretes". */
function SendList({
  title,
  options,
  skipped,
  onChange,
}: {
  title: string;
  options: Option[];
  skipped: string[];
  onChange: (skipped: string[]) => void;
}) {
  if (!options.length) return null;
  return (
    <fieldset className="flex flex-col gap-2">
      <legend className="mb-1 font-semibold">{title}</legend>
      <div className="grid grid-cols-1 gap-x-4 gap-y-2 sm:grid-cols-2">
        {options.map((o) => (
          <label key={o.id} className="flex items-center gap-2 text-sm">
            <input
              type="checkbox"
              className="size-5"
              checked={!skipped.includes(o.id)}
              onChange={(e) =>
                onChange(
                  e.target.checked
                    ? skipped.filter((x) => x !== o.id)
                    : [...skipped, o.id],
                )
              }
            />
            {o.name}
          </label>
        ))}
      </div>
    </fieldset>
  );
}

export type WinbackStats = { today: number; sent: number; returned: number };
export type OverdueStats = { today: number; sent: number };

export function MessageSettingsForm({
  initial,
  disciplines,
  staff,
  winback,
  overdue,
}: {
  initial: MessageSettingsInput;
  disciplines: Option[];
  staff: Option[];
  winback?: WinbackStats | null;
  overdue?: OverdueStats | null;
}) {
  const [v, setV] = useState(initial);
  // true só depois de a página ficar interativa (os testes esperam por isto).
  const ready = useSyncExternalStore(
    () => () => {},
    () => true,
    () => false,
  );
  const { msg, pending, run, clear } = useSave();
  const id = useId();
  const set = <K extends keyof MessageSettingsInput>(
    k: K,
    val: MessageSettingsInput[K],
  ) => {
    clear();
    setV((s) => ({ ...s, [k]: val }));
  };

  return (
    <form
      aria-label="Definições das mensagens"
      data-ready={ready}
      className="flex flex-col gap-5"
      onSubmit={(e) => {
        e.preventDefault();
        run(() => saveMessageSettings(v));
      }}
    >
      <div className="shadow-card flex flex-col gap-4 rounded-2xl bg-white p-5">
        <h3 className="font-semibold">Lembretes das consultas</h3>
        <Check
          checked={v.remindersEnabled}
          onChange={(x) => set("remindersEnabled", x)}
          label="Enviar lembretes"
          help="Desligado: não sai nenhum lembrete (os avisos de vaga do Pilates continuam)."
        />
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
          <label className="flex flex-col gap-1 text-sm" htmlFor={`${id}-days`}>
            <span className="font-semibold">Quantos dias antes</span>
            <span className="flex items-center gap-2">
              <input
                id={`${id}-days`}
                inputMode="numeric"
                className={`${inputCls} w-20`}
                value={v.daysBefore}
                onChange={(e) => set("daysBefore", e.target.value)}
              />
              {v.daysBefore === "1" ? "(véspera)" : "dias"}
            </span>
          </label>
          <label className="flex flex-col gap-1 text-sm" htmlFor={`${id}-time`}>
            <span className="font-semibold">A partir das</span>
            <TimeInput
              id={`${id}-time`}
              className={`${inputCls} w-32`}
              value={v.sendTime}
              onChange={(t) => set("sendTime", t)}
            />
          </label>
          <label
            className="flex flex-col gap-1 text-sm"
            htmlFor={`${id}-sender`}
          >
            <span className="font-semibold">Remetente do SMS</span>
            <input
              id={`${id}-sender`}
              className={`${inputCls} w-40`}
              value={v.smsSender}
              onChange={(e) => set("smsSender", e.target.value)}
            />
          </label>
        </div>
        <div className="flex flex-col gap-3">
          <Check
            checked={v.reminderSms}
            onChange={(x) => set("reminderSms", x)}
            label="Por SMS"
          />
          <Check
            checked={v.reminderEmail}
            onChange={(x) => set("reminderEmail", x)}
            label="Por email"
          />
          <Check
            checked={v.reminderPilates}
            onChange={(x) => set("reminderPilates", x)}
            label="Também nas aulas de Pilates"
            help="Quem tem lugar fixo recebe um lembrete por cada aula."
          />
        </div>
        <div className="flex flex-col gap-4 rounded-xl bg-[#f6f5f1] p-4">
          <p className="text-sm">
            <span className="font-semibold">
              Quem envia lembretes e avisos.
            </span>{" "}
            <span className="text-muted">
              Tira o visto às especialidades ou aos profissionais cujos utentes
              não devem receber lembretes nem avisos de marcação. Vale também
              para as aulas de Pilates (pelo instrutor).
            </span>
          </p>
          <SendList
            title="Especialidades"
            options={disciplines}
            skipped={v.skipDisciplines}
            onChange={(x) => set("skipDisciplines", x)}
          />
          <SendList
            title="Profissionais"
            options={staff}
            skipped={v.skipStaff}
            onChange={(x) => set("skipStaff", x)}
          />
        </div>
        <p className="text-muted text-sm">
          As marcações feitas depois desta hora para o dia seguinte também
          recebem lembrete. Os SMS só saem entre as 08:00 e as 21:00.
        </p>
      </div>

      <div className="shadow-card flex flex-col gap-3 rounded-2xl bg-white p-5">
        <h3 className="font-semibold">Avisos de marcação</h3>
        <Check
          checked={v.noticeEmail}
          onChange={(x) => set("noticeEmail", x)}
          label="Email quando a marcação é feita, mudada ou cancelada"
          help="Marcações online avisam sempre; na agenda, a receção escolhe em cada marcação (“Avisar o cliente”). Séries: um só email com a lista."
        />
      </div>

      <div className="shadow-card flex flex-col gap-3 rounded-2xl bg-white p-5">
        <h3 className="font-semibold">Notificações na app</h3>
        <p className="text-muted text-sm">
          Para quem ligou as notificações no telemóvel ou computador
          (Preferências na área de cliente; “A minha conta” na equipa). Só de
          dia (08:00–21:00) e sem dados de saúde.
        </p>
        <Check
          checked={v.pushClients}
          onChange={(x) => set("pushClients", x)}
          label="Clientes"
          help="Lembretes, avisos de marcação e vagas no Pilates (além do SMS/email)."
        />
        <Check
          checked={v.pushStaff}
          onChange={(x) => set("pushStaff", x)}
          label="Equipa"
          help="Cada profissional sabe quando um cliente marca, muda ou cancela online na sua agenda (sem nome nem serviço)."
        />
      </div>

      <div className="shadow-card flex flex-col gap-3 rounded-2xl bg-white p-5">
        <h3 className="font-semibold">Vagas no Pilates (lista de espera)</h3>
        <p className="text-muted text-sm">
          Quando abre um lugar, o cliente seguinte da lista recebe logo o aviso.
        </p>
        <Check
          checked={v.waitlistSms}
          onChange={(x) => set("waitlistSms", x)}
          label="Por SMS"
        />
        <Check
          checked={v.waitlistEmail}
          onChange={(x) => set("waitlistEmail", x)}
          label="Por email"
        />
      </div>

      <div
        className="shadow-card flex flex-col gap-3 rounded-2xl bg-white p-5"
        data-testid="survey-settings"
      >
        <h3 className="font-semibold">Inquérito de satisfação</h3>
        <p className="text-muted text-sm">
          Um email com as perguntas do inquérito (escolhidas em{" "}
          <Link
            href="/definicoes/inquerito"
            className="font-semibold text-[#083050] underline"
          >
            Definições → Inquérito de satisfação
          </Link>
          ). Só para quem autorizou «Inquéritos de satisfação»; nunca depois de
          consultas de Psicologia. Os resultados ficam em Relatórios.
        </p>
        <Check
          checked={v.surveyEnabled === true}
          onChange={(x) => set("surveyEnabled", x)}
          label="Enviar inquéritos"
        />
        <Check
          checked={v.surveyAfterFirst !== false}
          onChange={(x) => set("surveyAfterFirst", x)}
          label="No dia a seguir à 1.ª consulta"
        />
        <label
          className="flex flex-wrap items-center gap-2 text-sm"
          htmlFor={`${id}-idle`}
        >
          <span className="font-semibold">Quando está</span>
          <input
            id={`${id}-idle`}
            inputMode="numeric"
            className={`${inputCls} w-20`}
            value={v.surveyIdleDays ?? ""}
            onChange={(e) => set("surveyIdleDays", e.target.value)}
          />
          <span>
            dias sem vir e sem nada marcado (em branco = não enviar por isso)
          </span>
        </label>
      </div>

      <div
        className="shadow-card flex flex-col gap-3 rounded-2xl bg-white p-5"
        data-testid="winback-settings"
      >
        <h3 className="font-semibold">Convite para voltar</h3>
        <p className="text-muted text-sm">
          Um email «Há algum tempo que não nos visita» a quem deixou de vir e
          não tem nada marcado (consultas, aulas ou lugar fixo no Pilates). Só
          para quem autorizou «Promoções e novidades por email», no máximo uma
          vez por ano. Nunca usa a ficha clínica (nem a alta) e nunca vai para
          quem foi a Psicologia. O email só diz que a clínica está disponível e
          como marcar.
        </p>
        <Check
          checked={v.winbackEnabled === true}
          onChange={(x) => set("winbackEnabled", x)}
          label="Enviar convites para voltar"
        />
        <label
          className="flex flex-wrap items-center gap-2 text-sm"
          htmlFor={`${id}-winback`}
        >
          <span className="font-semibold">Ao fim de</span>
          <input
            id={`${id}-winback`}
            inputMode="numeric"
            className={`${inputCls} w-20`}
            value={v.winbackMonths ?? ""}
            onChange={(e) => set("winbackMonths", e.target.value)}
          />
          <span>meses sem vir (2 a 24)</span>
        </label>
        {winback ? (
          <p className="text-sm" data-testid="winback-stats">
            Hoje sairiam <strong>{winback.today}</strong>{" "}
            {winback.today === 1 ? "convite" : "convites"}. Nos últimos 12
            meses: <strong>{winback.sent}</strong> enviados,{" "}
            <strong>{winback.returned}</strong> voltaram a marcar.
          </p>
        ) : null}
      </div>

      <div
        className="shadow-card flex flex-col gap-3 rounded-2xl bg-white p-5"
        data-testid="overdue-settings"
      >
        <h3 className="font-semibold">Mensalidade do Pilates por pagar</h3>
        <p className="text-muted text-sm">
          Um email ao cliente quando a mensalidade passa do dia limite do
          pagamento (Definições → Pilates) sem estar paga. Diz só o mês e o
          valor (nunca «Pilates»), e o link para pagar online se os pagamentos
          online da mensalidade estiverem ligados. Sai uma vez por mês em
          atraso, só para quem não recusou «Lembretes e avisos»; se pagar antes,
          não sai.
        </p>
        <Check
          checked={v.overdueEnabled === true}
          onChange={(x) => set("overdueEnabled", x)}
          label="Avisar o cliente da mensalidade por pagar"
        />
        <label
          className="flex flex-wrap items-center gap-2 text-sm"
          htmlFor={`${id}-overdue`}
        >
          <span className="font-semibold">Enviar</span>
          <input
            id={`${id}-overdue`}
            inputMode="numeric"
            className={`${inputCls} w-20`}
            value={v.overdueDays ?? ""}
            onChange={(e) => set("overdueDays", e.target.value)}
          />
          <span>dias depois do dia limite (1 a 60)</span>
        </label>
        {overdue ? (
          <p className="text-sm" data-testid="overdue-stats">
            Hoje sairiam <strong>{overdue.today}</strong>{" "}
            {overdue.today === 1 ? "aviso" : "avisos"}. Nos últimos 12 meses:{" "}
            <strong>{overdue.sent}</strong> enviados.
          </p>
        ) : null}
      </div>

      <SaveMessage msg={msg} testId="messages-result" />
      <button
        type="submit"
        disabled={pending}
        className={`${btnPrimary} self-start`}
      >
        Guardar
      </button>
    </form>
  );
}
