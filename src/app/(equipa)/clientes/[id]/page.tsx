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
import { STATUS_LABELS } from "@/lib/agenda/types";
import { ageOn, SEX_LABELS } from "@/lib/clients/form";
import {
  clientAppointments,
  getClient,
  logClientView,
  type ClientAppointment,
} from "@/lib/clients/queries";
import { dateKeyOf } from "@/lib/time/lisbon";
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
            <li
              key={a.id}
              className="flex flex-wrap items-baseline justify-between gap-x-4 gap-y-0.5 px-4 py-2.5 text-sm"
            >
              <span className="font-semibold">
                {whenFmt.format(new Date(a.startsAt))}
              </span>
              <span className="text-[#33475a]">
                {a.serviceName} · {a.staffName}
              </span>
              <span className="text-muted">{STATUS_LABELS[a.status]}</span>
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
  await logClientView(id);
  const sp = await searchParams;
  const saved = sp.guardado === "1";
  const merged = sp.juntou === "1";
  const canManage = perms.has("clients.manage");
  const canCollect = canManage || perms.has("clinical.access");
  const canWaitlist =
    perms.has("agenda.manage") || perms.has("agenda.manage_own");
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
  const [account, packTypes] =
    tab === "conta" && perms.has("payments.manage")
      ? await Promise.all([loadClientAccountServer(id), listPackTypes()])
      : [null, []];

  const address = [
    client.billing_address,
    [client.postal_code, client.city].filter(Boolean).join(" "),
  ]
    .filter(Boolean)
    .join(", ");

  return (
    <main className="mx-auto flex w-full max-w-4xl flex-1 flex-col gap-6 px-4 py-6 sm:px-6">
      <Link href="/clientes" className="text-sm font-semibold underline">
        ← Clientes
      </Link>

      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h1 className="text-2xl font-semibold">{client.full_name}</h1>
          <p className="text-muted text-sm">
            {client.birth_date
              ? `${ageOn(client.birth_date, today)} anos · `
              : ""}
            {client.profession ? `${client.profession} · ` : ""}
            Ficha criada a {formatDate(client.created_at)}
            {client.legacy_ref ? ` · Zappy n.º ${client.legacy_ref}` : ""}
          </p>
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
        {canManage || perms.has("clinical.access") || canWaitlist ? (
          <div className="flex flex-wrap items-start gap-2">
            {canWaitlist ? (
              <Link
                href={
                  waiting.length
                    ? "/agenda/espera"
                    : `/agenda/espera?cliente=${id}`
                }
                data-testid="client-waitlist"
                className="flex h-11 items-center rounded-xl bg-[#f1f4f8] px-4 font-semibold text-[#083050]"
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
            ) : null}
            {perms.has("clinical.access") ? (
              <Link
                href={`/clientes/${id}/clinica`}
                className="flex h-11 items-center rounded-xl border border-[#083050] bg-white px-4 font-semibold text-[#083050]"
              >
                Ficha clínica
              </Link>
            ) : null}
            {canManage ? (
              <Link
                href={`/clientes/${id}/editar`}
                className="flex h-11 items-center rounded-xl bg-[#083050] px-4 font-semibold text-white"
              >
                Editar
              </Link>
            ) : null}
            {canManage && !client.merged_into ? (
              <ActiveToggle id={id} active={client.is_active} />
            ) : null}
            {canManage && perms.has("clients.merge") && !client.merged_into ? (
              <Link
                href={`/clientes/${id}/juntar`}
                className="flex h-11 items-center rounded-xl bg-[#f1f4f8] px-4 font-semibold text-[#083050]"
              >
                Juntar fichas
              </Link>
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
              {client.contactsHidden ? (
                <Item label="Contactos" value="Sem acesso" />
              ) : (
                <>
                  <Item label="Telemóvel" value={client.phone_e164} />
                  <Item label="Outro telefone" value={client.phone_alt_e164} />
                  <Item label="Email" value={client.email} />
                </>
              )}
              <Item
                label="Data de nascimento"
                value={
                  client.birth_date ? formatDateKey(client.birth_date) : null
                }
              />
              <Item
                label="Sexo"
                value={client.sex ? SEX_LABELS[client.sex] : null}
              />
              <Item label="Profissão" value={client.profession} />
              <Item label="NIF" value={client.nif} />
              <Item label="Nome na fatura" value={client.billing_name} />
              <Item label="Morada" value={address} />
              <Item
                label="Profissional habitual"
                value={client.preferredStaffName}
              />
              <Item label="Desconto habitual" value={client.discountName} />
              <Item label="Como nos conheceu" value={client.source} />
            </dl>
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
