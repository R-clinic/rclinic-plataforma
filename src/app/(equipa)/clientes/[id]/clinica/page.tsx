import type { Metadata } from "next";
import { loadClientInsurances } from "@/lib/insurance/queries";
import { currentInsurances } from "@/lib/insurance/insurance";
import Link from "next/link";
import { notFound } from "next/navigation";
import { ClinicalExtrasView } from "@/components/clinical/ClinicalExtrasView";
import { ClinicalRecordView } from "@/components/clinical/ClinicalRecordView";
import { ExercisePlansView } from "@/components/clinical/ExercisePlansView";
import { ReasonGate } from "@/components/clinical/ReasonGate";
import { getStaffSession } from "@/lib/auth/staff";
import { getMyPermissions } from "@/lib/auth/permissions";
import { isUuid } from "@/lib/agenda/booking";
import { getClient } from "@/lib/clients/queries";
import {
  colleagues,
  loadClinicalAccess,
  loadClinicalExtras,
  loadExerciseLibrary,
  loadExercisePlans,
  loadClinicalRecord,
  loadTemplates,
  myAppointmentsWith,
} from "@/lib/clinical/queries";
import { rolesAndDisciplines } from "@/lib/settings/queries";
import { dateKeyOf, isDateKey } from "@/lib/time/lisbon";

export const metadata: Metadata = { title: "Ficha clínica" };
export const instant = false;

export default async function ClinicalPage({
  params,
  searchParams,
}: PageProps<"/clientes/[id]/clinica">) {
  const session = await getStaffSession();
  if (session.state !== "ok") return null;
  const { id } = await params;
  if (!isUuid(id)) notFound();
  const perms = await getMyPermissions();

  const shell = (children: React.ReactNode, name?: string) => (
    <main className="mx-auto flex w-full max-w-[1240px] flex-1 flex-col gap-4 px-4 py-6 sm:px-8">
      <div>
        <Link
          href={`/clientes/${id}`}
          className="text-[13px] font-semibold text-[#5b6b7a] no-underline hover:underline"
        >
          ‹ {name ?? "Ficha do cliente"}
        </Link>
        <h1 className="mt-1.5 text-[28px] font-bold tracking-tight">
          Ficha clínica{name ? ` — ${name}` : ""}
        </h1>
      </div>
      {children}
    </main>
  );

  if (!perms.has("clinical.access"))
    return shell(<p>O teu acesso não inclui as fichas clínicas.</p>);

  const client = await getClient(id);
  if (!client) notFound();

  const record = await loadClinicalRecord(id);
  if (!record) return shell(<ReasonGate clientId={id} />, client.full_name);

  const [
    access,
    extras,
    templates,
    appts,
    people,
    { disciplines },
    plans,
    library,
    insurances,
  ] = await Promise.all([
    loadClinicalAccess(id),
    loadClinicalExtras(id),
    loadTemplates(),
    myAppointmentsWith(id, session.staff.id),
    colleagues(),
    rolesAndDisciplines(),
    loadExercisePlans(id),
    loadExerciseLibrary(),
    loadClientInsurances(id),
  ]);
  const names = Object.fromEntries(disciplines.map((d) => [d.id, d.name]));
  const myDisciplines = access.my_disciplines
    .filter((d) => names[d])
    .map((d) => ({ id: d, name: names[d] }));
  const sp = await searchParams;
  const start =
    typeof sp.marcacao === "string" && appts.some((a) => a.id === sp.marcacao)
      ? sp.marcacao
      : undefined;
  // Da janela da marcação: "Declaração de inaptidão" / "Pedido de sessões" abrem o documento já escolhido.
  const docKind =
    sp.documento === "inaptidao"
      ? "unfitness"
      : sp.documento === "pedido-sessoes"
        ? "session_request"
        : null;
  const startDocument = docKind
    ? ({
        kind: docKind,
        from:
          typeof sp.data === "string" && isDateKey(sp.data)
            ? sp.data
            : dateKeyOf(new Date()),
      } as const)
    : undefined;

  return shell(
    <div className="flex flex-wrap items-start gap-5">
      <div className="flex min-w-0 flex-[999_1_600px] flex-col">
        <ClinicalRecordView
          clientId={id}
          record={record}
          myDisciplines={myDisciplines}
          disciplineNames={names}
          templates={templates.filter((t) => !t.forPortal)}
          appointments={appts}
          colleagues={people.filter((p) => p.id !== session.staff.id)}
          startAppointmentId={start}
          readOnlyUntil={access.grant_until}
        />
      </div>
      <aside
        aria-label="Documentos e exercícios"
        className="flex min-w-0 flex-[1_1_320px] flex-col gap-4 lg:max-w-[400px]"
      >
        {extras ? (
          <ClinicalExtrasView
            clientId={id}
            clientName={client.full_name}
            clientSex={client.sex}
            insurances={currentInsurances(
              insurances,
              dateKeyOf(new Date()),
            ).map((i) => ({
              name: i.insurerName,
              memberNumber: i.memberNumber,
            }))}
            record={record}
            extras={extras}
            myDisciplines={myDisciplines}
            disciplineNames={names}
            startDocument={startDocument}
          />
        ) : null}
        {plans ? (
          <ExercisePlansView
            clientId={id}
            record={record}
            plans={plans}
            library={library}
            myDisciplines={myDisciplines}
            disciplineNames={names}
          />
        ) : null}
      </aside>
    </div>,
    client.full_name,
  );
}
