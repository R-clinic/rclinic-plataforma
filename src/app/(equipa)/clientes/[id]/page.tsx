import type { Metadata } from "next";
import { formatDate, formatDateKey } from "@/lib/time/format";
import Link from "next/link";
import { URGENCY_LABELS } from "@/lib/agenda/waitlist";
import { notFound } from "next/navigation";
import { ActiveToggle } from "@/components/clients/ActiveToggle";
import { getStaffSession } from "@/lib/auth/staff";
import { getMyPermissions } from "@/lib/auth/permissions";
import { ClientPilatesPanel } from "@/components/pilates/ClientPilatesPanel";
import { ClientAccountPanel } from "@/components/billing/ClientAccountPanel";
import { PaymentRequestPanel } from "@/components/payments/PaymentRequestPanel";
import { loadStaffPayables } from "@/lib/payments/queries";
import { ClientConsentsPanel } from "@/components/messages/ClientConsentsPanel";
import { MessageLog } from "@/components/messages/MessageLog";
import { ClientInsurancesPanel } from "@/components/clients/ClientInsurancesPanel";
import {
  listActCodes,
  listInsurers,
  loadClientCredentials,
  loadClientInsurances,
} from "@/lib/insurance/queries";
import { listPackTypes, loadClientAccountServer } from "@/lib/billing/queries";
import { loadClientPilates, loadPlanSuggestion } from "@/lib/pilates/queries";
import { isUuid } from "@/lib/agenda/booking";
import { statusLabel } from "@/lib/agenda/standby";
import { appointmentHref, openAppointmentLabel } from "@/lib/agenda/open-link";
import { ageOn, SEX_LABELS } from "@/lib/clients/form";
import {
  CLIENT_STATUS_LABELS,
  CLIENT_STATUS_STYLE,
  phoneForCsv,
  sinceLabel,
} from "@/lib/clients/list";
import {
  clientAppointments,
  clientCurrentAppointment,
  clientStanding,
  getClient,
  logClientView,
  type ClientAppointment,
} from "@/lib/clients/queries";
import { addDays, dateKeyOf } from "@/lib/time/lisbon";
import { packAlertsByClient } from "@/lib/billing/pack-alerts";
import {
  attendanceChip,
  attendanceMap,
  attendanceSerious,
  attendanceText,
} from "@/lib/clients/attendance";
import { createClient } from "@/lib/supabase/server";

export const metadata: Metadata = { title: "Ficha do cliente" };
export const instant = false;

const whenFmt = new Intl.DateTimeFormat("pt-PT", {
  timeZone: "Europe/Lisbon",
  weekday: "short",
  day: "2-digit",
  month: "2-digit",
  year: "numeric",
  hour: "2-digit",
  minute: "2-digit",
});

function Item({ label, value }: { label: string; value: string | null }) {
  return (
    <div>
      <dt className="text-muted text-sm">{label}</dt>
      <dd className="mt-0.5 font-semibold break-words">{value || "—"}</dd>
    </div>
  );
}

const btn =
  "flex h-11 items-center gap-1.5 rounded-xl px-4 font-semibold whitespace-nowrap";
const btnSecondary = `${btn} bg-[#f1f4f8] text-[#083050]`;

function ApptList({
  title,
  items,
  empty,
}: {
  title: string;
  items: ClientAppointment[];
  empty: string;
}) {
  return (
    <section aria-label={title} className="flex flex-col gap-2">
      <h2 className="text-lg font-semibold">{title}</h2>
      {items.length ? (
        <ul className="shadow-card divide-y divide-[#ece9e2] rounded-2xl bg-white">
          {items.map((a) => (
            <li key={a.id}>
              {/* Carregar abre a agenda nesse dia, com a janela da marcação aberta. */}
              <Link
                href={appointmentHref(a.id)}
                data-testid="client-appt-link"
                className="flex flex-wrap items-baseline justify-between gap-x-4 gap-y-0.5 px-4 py-2.5 text-sm text-inherit no-underline hover:bg-[#faf9f6]"
              >
                <span className="font-semibold">
                  {whenFmt.format(new Date(a.startsAt))}
                </span>
                <span className="text-[#33475a]">
                  {a.serviceName} · {a.staffName}
                </span>
                <span className="text-muted">
                  {statusLabel(a)} <span aria-hidden="true">›</span>
                </span>
              </Link>
            </li>
          ))}
        </ul>
      ) : (
        <p className="text-muted text-sm">{empty}</p>
      )}
    </section>
  );
}

/** Separadores da ficha (como no Zappy); cada um só carrega o que mostra. */
const TABS = {
  resumo: "Resumo",
  marcacoes: "Marcações",
  conta: "Conta e pagamentos",
  pilates: "Pilates",
  comunicacoes: "Consentimentos e mensagens",
} as const;
type Tab = keyof typeof TABS;

function TabBar({
  id,
  tabs,
  current,
}: {
  id: string;
  tabs: Tab[];
  current: Tab;
}) {
  return (
    <nav
      aria-label="Separadores da ficha"
      className="flex gap-1 overflow-x-auto border-b border-[#ece9e2]"
    >
      {tabs.map((t) => (
        <Link
          key={t}
          href={
            t === "resumo"
              ? `/clientes/${id}`
              : `/clientes/${id}?separador=${t}`
          }
          aria-current={t === current ? "page" : undefined}
          scroll={false}
          className={`-mb-px shrink-0 border-b-2 px-3 py-2.5 text-sm font-semibold whitespace-nowrap ${
            t === current
              ? "border-[#c89d56] text-[#083050]"
              : "border-transparent text-[#5b6b7a] hover:text-[#083050]"
          }`}
        >
          {TABS[t]}
        </Link>
      ))}
    </nav>
  );
}

export default async function ClientPage({
  params,
  searchParams,
}: PageProps<"/clientes/[id]">) {
  const session = await getStaffSession();
  if (session.state !== "ok") return null;
  const { id } = await params;
  if (!isUuid(id)) notFound();

  const [client, perms] = await Promise.all([
    getClient(id),
    getMyPermissions(),
  ]);
  if (!client) notFound(); // sem permissão o RLS também não devolve nada
  const supabaseAtt = await createClient();
  const [standing, attRes, packRes] = await Promise.all([
    clientStanding(client),
    supabaseAtt.rpc("client_attendance", { p_ids: [id] }),
    supabaseAtt.rpc("client_pack_alerts", { p_ids: [id] }),
    logClientView(id),
  ]);
  // Controlo de faltas (faltas e desmarcações tardias no período das Definições → Portal).
  const attendance = attendanceMap(attRes.data).get(id) ?? null;
  // Packs a acabar ou a expirar: a receção propõe a renovação.
  const packAlerts =
    packAlertsByClient(packRes.data, dateKeyOf(new Date())).get(id) ?? [];
  const sp = await searchParams;
  const saved = sp.guardado === "1";
  const merged = sp.juntou === "1";
  const canManage = perms.has("clients.manage");
  const canCollect = canManage || perms.has("clinical.access");
  const canWaitlist =
    perms.has("agenda.manage") || perms.has("agenda.manage_own");
  // Marcar daqui: abre a agenda já com o cliente escolhido.
  const canBook = canWaitlist;
  const canPilates =
    perms.has("pilates.attendance") || perms.has("pilates.manage");
  const tabs: Tab[] = [
    "resumo",
    "marcacoes",
    ...(perms.has("payments.manage") ? (["conta"] as const) : []),
    ...(canPilates ? (["pilates"] as const) : []),
    "comunicacoes",
  ];
  const tab: Tab = tabs.includes(sp.separador as Tab)
    ? (sp.separador as Tab)
    : "resumo";
  const today = dateKeyOf(new Date());
  const supabase = await createClient();
  // «Abrir marcação»: a de hoje (ou a próxima) abre logo a janela da marcação.
  const current = await clientCurrentAppointment(id);

  const waiting = canWaitlist
    ? ((
        await supabase
          .from("booking_waitlist")
          .select("id, urgency, discipline:disciplines(name)")
          .eq("client_id", id)
          .eq("status", "open")
      ).data ?? [])
    : [];
  const [insurances, insurers, credentials, actCodes] =
    tab === "resumo"
      ? await Promise.all([
          loadClientInsurances(id),
          canManage ? listInsurers() : Promise.resolve([]),
          loadClientCredentials(id),
          canManage ? listActCodes() : Promise.resolve([]),
        ])
      : [[], [], [], []];
  const appts =
    tab === "resumo" || tab === "marcacoes"
      ? await clientAppointments(id, tab === "resumo" ? 5 : 100)
      : null;
  const [consentsRes, commsRes, sentRes] =
    tab === "comunicacoes"
      ? await Promise.all([
          supabase.rpc("consents_list", { p_client: id }),
          supabase.rpc("client_consent_state", { p_client: id }),
          supabase.rpc("message_log", { p_limit: 10, p_client: id }),
        ])
      : [null, null, null];
  const consents = consentsRes?.data ?? [];
  const pilates =
    tab === "pilates" && canPilates ? await loadClientPilates(id, today) : null;
  // Mensalidade que não bate certo com os lugares fixos (só quem gere o Pilates/pagamentos).
  const planSuggestion =
    pilates && (perms.has("pilates.manage") || perms.has("payments.manage"))
      ? await loadPlanSuggestion(id)
      : null;
  const [account, packTypes, payables] =
    tab === "conta" && perms.has("payments.manage")
      ? await Promise.all([
          loadClientAccountServer(id),
          listPackTypes(),
          loadStaffPayables(id),
        ])
      : [null, [], null];

  const address = [
    client.billing_address,
    [client.postal_code, client.city].filter(Boolean).join(" "),
  ]
    .filter(Boolean)
    .join(", ");

  // Só os campos preenchidos ficam à vista; os vazios abrem-se à parte.
  const fields: { label: string; value: string | null }[] = [
    ...(client.contactsHidden
      ? [{ label: "Contactos", value: "Sem acesso" }]
      : [
          { label: "Telemóvel", value: phoneForCsv(client.phone_e164) },
          {
            label: "Outro telefone",
            value: phoneForCsv(client.phone_alt_e164),
          },
          { label: "Email", value: client.email },
        ]),
    {
      label: "Data de nascimento",
      value: client.birth_date ? formatDateKey(client.birth_date) : null,
    },
    { label: "Sexo", value: client.sex ? SEX_LABELS[client.sex] : null },
    { label: "Profissão", value: client.profession },
    { label: "NIF", value: client.nif },
    { label: "Nome na fatura", value: client.billing_name },
    { label: "Morada", value: address },
    { label: "Profissional habitual", value: client.preferredStaffName },
    { label: "Desconto habitual", value: client.discountName },
    { label: "Como nos conheceu", value: client.source },
    { label: "Ficha criada", value: formatDate(client.created_at) },
    { label: "N.º no Zappy", value: client.legacy_ref },
  ];
  const emptyFields = fields.filter((f) => !f.value);

  const waitlistLink = (
    <Link
      href={waiting.length ? "/agenda/espera" : `/agenda/espera?cliente=${id}`}
      data-testid="client-waitlist"
      className={btnSecondary}
    >
      {waiting.length
        ? `Na lista de espera (${waiting
            .map(
              (w) =>
                `${w.discipline?.name ?? ""}, ${URGENCY_LABELS[w.urgency].toLowerCase()}`,
            )
            .join("; ")})`
        : "Pôr na lista de espera"}
    </Link>
  );
  const moreNewBooking = Boolean(canBook && client.is_active && current);
  const moreManage =
    canManage &&
    !client.merged_into &&
    (client.is_active || perms.has("clients.merge"));
  const canAudit = perms.has("audit.view");
  const moreItems =
    moreNewBooking ||
    (canWaitlist && !waiting.length) ||
    moreManage ||
    canAudit ||
    perms.has("clients.export");

  return (
    <main className="mx-auto flex w-full max-w-4xl flex-1 flex-col gap-6 px-4 py-6 sm:px-6">
      <Link href="/clientes" className="text-sm font-semibold underline">
        ← Clientes
      </Link>

      <div className="flex flex-col gap-3">
        <div>
          <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
            <h1 className="text-[28px] leading-tight font-bold">
              {client.full_name}
            </h1>
            {standing && client.is_active ? (
              <span
                data-testid="client-status"
                className={`rounded-full px-2.5 py-0.5 text-sm font-semibold ${CLIENT_STATUS_STYLE[standing.status]}`}
              >
                {CLIENT_STATUS_LABELS[standing.status]}
              </span>
            ) : null}
            {attendance ? (
              <span
                data-testid="client-attendance"
                title={attendanceText(attendance)}
                className={`rounded-full px-2.5 py-0.5 text-sm font-semibold ${
                  attendanceSerious(attendance)
                    ? "bg-[#fbeceb] text-[#8a1c14]"
                    : "bg-[#fbf6ec] text-[#5c4415]"
                }`}
              >
                {attendanceChip(attendance)}
              </span>
            ) : null}
          </div>
          {/* O essencial ao lado do nome: idade, telemóvel, quem costuma ver e quando veio. */}
          <p className="text-muted mt-1 text-sm" data-testid="client-summary">
            {[
              client.birth_date
                ? `${ageOn(client.birth_date, today)} anos`
                : null,
              phoneForCsv(client.phone_e164),
              client.preferredStaffName
                ? `habitual: ${client.preferredStaffName}`
                : null,
              standing?.lastVisit
                ? `última vez ${sinceLabel(dateKeyOf(new Date(standing.lastVisit)), today)}`
                : null,
            ]
              .filter(Boolean)
              .join(" · ") || "Ficha sem dados pessoais."}
          </p>
          {packAlerts.length ? (
            <div
              data-testid="client-pack-alert"
              className="mt-2 flex flex-wrap items-center gap-x-3 gap-y-1 rounded-xl bg-[#eef3f8] px-3 py-2 text-sm text-[#083050]"
            >
              <span className="font-semibold">{packAlerts.join(" · ")}</span>
              {perms.has("payments.manage") ? (
                <Link
                  href={`/clientes/${id}?separador=conta`}
                  className="font-semibold underline"
                >
                  Vender outro pack
                </Link>
              ) : null}
            </div>
          ) : null}
          {client.merged_into ? (
            <p className="mt-2 rounded-lg bg-[#f1f3f6] px-2 py-1 text-sm font-semibold">
              Ficha junta a outra (repetida).{" "}
              <Link
                href={`/clientes/${client.merged_into}`}
                className="underline"
              >
                Abrir a ficha que ficou
              </Link>
            </p>
          ) : !client.is_active ? (
            <p className="mt-2 inline-block rounded-lg bg-[#f1f3f6] px-2 py-1 text-sm font-semibold">
              Ficha desativada
            </p>
          ) : null}
        </div>
        {current ||
        canBook ||
        canManage ||
        perms.has("clinical.access") ||
        canWaitlist ? (
          <div className="relative flex flex-wrap items-start gap-2">
            {current ? (
              <Link
                href={appointmentHref(current.id)}
                data-testid="client-open-appointment"
                className={`${btn} bg-[#c89d56] text-[#0b1f33] hover:bg-[#bf9249]`}
              >
                {openAppointmentLabel(current.startsAt, current.today)}
              </Link>
            ) : null}
            {canBook && client.is_active && !current ? (
              <Link
                href={`/agenda?cliente=${id}`}
                data-testid="client-new-booking"
                className={`${btn} bg-[#c89d56] text-[#0b1f33] hover:bg-[#bf9249]`}
              >
                <span aria-hidden="true" className="text-lg leading-none">
                  +
                </span>
                Nova marcação
              </Link>
            ) : null}
            {perms.has("clinical.access") ? (
              <Link
                href={`/clientes/${id}/clinica`}
                className={`${btn} bg-[#083050] text-white`}
              >
                Ficha clínica
              </Link>
            ) : null}
            {canManage ? (
              <Link href={`/clientes/${id}/editar`} className={btnSecondary}>
                Editar
              </Link>
            ) : null}
            {/* Na lista de espera: fica à vista (é informação); senão vai para «Mais». */}
            {canWaitlist && waiting.length ? waitlistLink : null}
            {canManage && !client.merged_into && !client.is_active ? (
              <ActiveToggle id={id} active={false} />
            ) : null}
            {moreItems ? (
              // Menos usados: nova marcação (quando já há uma), lista de espera,
              // desativar e juntar fichas.
              // A chave muda com o endereço: depois de guardar/juntar o menu volta fechado.
              <details
                key={JSON.stringify(sp)}
                className="group sm:relative"
                data-testid="client-more"
              >
                <summary
                  className={`${btnSecondary} cursor-pointer list-none [&::-webkit-details-marker]:hidden`}
                >
                  Mais
                  <span
                    aria-hidden="true"
                    className="text-xs transition-transform group-open:rotate-180"
                  >
                    ▾
                  </span>
                </summary>
                <div className="absolute inset-x-0 z-30 mt-2 flex flex-col gap-2 rounded-2xl bg-white p-2 shadow-[0_1px_2px_rgba(8,48,80,0.06),0_14px_34px_rgba(8,48,80,0.14)] sm:inset-x-auto sm:left-0 sm:w-[300px] sm:max-w-[calc(100vw-2rem)]">
                  {moreNewBooking ? (
                    <Link
                      href={`/agenda?cliente=${id}`}
                      data-testid="client-new-booking"
                      className={btnSecondary}
                    >
                      <span aria-hidden="true" className="text-lg leading-none">
                        +
                      </span>
                      Nova marcação
                    </Link>
                  ) : null}
                  {canWaitlist && !waiting.length ? waitlistLink : null}
                  {moreManage && client.is_active ? (
                    <ActiveToggle id={id} active />
                  ) : null}
                  {moreManage && perms.has("clients.merge") ? (
                    <Link
                      href={`/clientes/${id}/juntar`}
                      className={btnSecondary}
                    >
                      Juntar fichas
                    </Link>
                  ) : null}
                  {perms.has("clients.export") ? (
                    <a
                      href={`/clientes/${id}/dados`}
                      download
                      data-testid="client-data-export"
                      className={btnSecondary}
                    >
                      Exportar os dados deste cliente
                    </a>
                  ) : null}
                  {canAudit ? (
                    <Link
                      href={`/definicoes/auditoria?cliente=${id}&de=${addDays(today, -365)}`}
                      data-testid="client-audit"
                      className={btnSecondary}
                    >
                      Quem abriu ou mudou esta ficha
                    </Link>
                  ) : null}
                </div>
              </details>
            ) : null}
          </div>
        ) : null}
      </div>

      {merged ? (
        <p
          role="status"
          className="rounded-xl bg-[#e8f4ee] p-3 text-sm text-[#1f5139]"
        >
          Fichas juntas: tudo o que estava na ficha repetida está agora aqui.
        </p>
      ) : null}
      {saved ? (
        <p
          role="status"
          className="rounded-xl bg-[#e8f4ee] p-3 text-sm text-[#1f5139]"
        >
          Ficha guardada.
        </p>
      ) : null}

      <TabBar id={id} tabs={tabs} current={tab} />

      {tab === "resumo" ? (
        <>
          <section
            aria-label="Dados da ficha"
            className="shadow-card rounded-2xl bg-white p-5"
          >
            <dl className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
              {fields
                .filter((f) => f.value)
                .map((f) => (
                  <Item key={f.label} label={f.label} value={f.value} />
                ))}
            </dl>
            {emptyFields.length ? (
              <details className="mt-4" data-testid="empty-fields">
                <summary className="cursor-pointer text-sm font-semibold text-[#083050]">
                  Mostrar campos vazios ({emptyFields.length})
                </summary>
                <dl className="mt-3 grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
                  {emptyFields.map((f) => (
                    <Item key={f.label} label={f.label} value={null} />
                  ))}
                </dl>
              </details>
            ) : null}
            {client.agenda_note ? (
              <p className="mt-4 rounded-xl bg-[#fbf6ec] p-3 text-sm">
                <span className="block text-xs text-[#5c4415]">
                  Observação na agenda
                </span>
                {client.agenda_note}
              </p>
            ) : null}
          </section>

          <ClientInsurancesPanel
            clientId={id}
            insurances={insurances}
            insurers={insurers
              .filter((i) => i.isActive)
              .map((i) => ({ id: i.id, name: i.name }))}
            credentials={credentials}
            actCodes={actCodes
              .filter((c) => c.isActive)
              .map((c) => ({ code: c.code, label: c.label }))}
            today={today}
            canManage={canManage && !client.merged_into}
            canReimburse={perms.has("payments.manage")}
          />

          <ApptList
            title="Próximas marcações"
            items={appts?.upcoming ?? []}
            empty="Sem marcações futuras."
          />
          {appts && (appts.upcoming.length || appts.past.length) ? (
            <Link
              href={`/clientes/${id}?separador=marcacoes`}
              className="text-sm font-semibold underline"
            >
              Ver todas as marcações
            </Link>
          ) : null}
        </>
      ) : null}

      {tab === "marcacoes" ? (
        <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
          <ApptList
            title="Próximas marcações"
            items={appts?.upcoming ?? []}
            empty="Sem marcações futuras."
          />
          <ApptList
            title="Últimas marcações"
            items={appts?.past ?? []}
            empty="Ainda não teve marcações."
          />
        </div>
      ) : null}

      {account ? (
        <ClientAccountPanel
          clientId={id}
          clientNif={client.nif}
          account={account}
          packTypes={packTypes.filter((t) => t.isActive)}
          today={today}
        />
      ) : null}
      {account && payables ? (
        <PaymentRequestPanel clientId={id} data={payables} />
      ) : null}

      {pilates ? (
        <ClientPilatesPanel
          clientId={id}
          data={pilates}
          canManage={perms.has("pilates.manage")}
          planSuggestion={planSuggestion}
        />
      ) : null}

      {tab === "comunicacoes" ? (
        <>
          <section
            aria-labelledby="consents-title"
            className="flex flex-col gap-2"
          >
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h2 id="consents-title" className="text-lg font-semibold">
                Consentimentos
              </h2>
              {canCollect ? (
                <Link
                  href={`/clientes/${id}/consentimento`}
                  className="flex h-10 items-center rounded-[10px] bg-[#f1f4f8] px-3 text-sm font-semibold text-[#083050]"
                >
                  Recolher assinatura (tablet)
                </Link>
              ) : null}
            </div>
            {consents.length ? (
              <ul
                aria-label="Consentimentos assinados"
                className="shadow-card divide-y divide-[#ece9e2] rounded-2xl bg-white"
              >
                {consents.map((c) => (
                  <li
                    key={c.id}
                    className="flex flex-wrap items-baseline justify-between gap-x-4 gap-y-0.5 px-4 py-2.5 text-sm"
                  >
                    <Link
                      href={`/clientes/${id}/consentimento/${c.id}`}
                      className="font-semibold underline"
                    >
                      {c.title}
                    </Link>
                    <span className="text-muted">
                      v{c.version} · {c.signer_name} ·{" "}
                      {whenFmt.format(new Date(c.signed_at))}
                      {c.revoked_at ? " · revogado" : ""}
                    </span>
                  </li>
                ))}
              </ul>
            ) : (
              <p className="text-muted text-sm">
                Ainda não assinou consentimentos.
              </p>
            )}
          </section>

          {commsRes?.data ? (
            <ClientConsentsPanel
              clientId={id}
              states={commsRes.data}
              canManage={canManage}
            />
          ) : null}

          {sentRes?.data?.length ? (
            <section
              aria-labelledby="sent-title"
              className="flex flex-col gap-2"
            >
              <h2 id="sent-title" className="text-lg font-semibold">
                Mensagens enviadas
              </h2>
              <MessageLog
                rows={sentRes.data}
                showClient={false}
                label="Mensagens enviadas"
              />
            </section>
          ) : null}
        </>
      ) : null}

      <p className="text-muted text-xs">
        A ficha clínica fica numa área separada, só para quem acompanha o
        cliente.
      </p>
    </main>
  );
}
