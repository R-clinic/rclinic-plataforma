import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { InviteButton } from "@/components/settings/InviteButton";
import { HoursEditor } from "@/components/settings/HoursEditor";
import { PermissionsEditor } from "@/components/settings/PermissionsEditor";
import { ServicesRoomsEditor } from "@/components/settings/ServicesRoomsEditor";
import { StaffForm } from "@/components/settings/StaffForm";
import { TimeOffManager } from "@/components/settings/TimeOffManager";
import { dateKeyOf } from "@/lib/time/lisbon";
import { setupGaps } from "@/lib/settings/staff";
import { getStaffSession } from "@/lib/auth/staff";
import { getMyPermissions } from "@/lib/auth/permissions";
import { isUuid } from "@/lib/agenda/booking";
import {
  getStaffDetail,
  getStaffExtras,
  rolesAndDisciplines,
} from "@/lib/settings/queries";

export const metadata: Metadata = { title: "Membro da equipa" };
export const instant = false;

const ACCOUNT_TEXT = {
  none: "Ainda não tem conta. Envia o convite: recebe um email para escolher a palavra-passe.",
  invited: "Convite enviado; ainda não entrou.",
  active: "Já entrou na plataforma.",
  unknown: "Tem conta.",
} as const;

export default async function StaffMemberPage({
  params,
  searchParams,
}: PageProps<"/definicoes/equipa/[id]">) {
  const session = await getStaffSession();
  if (session.state !== "ok") return null;
  const { id } = await params;
  if (!isUuid(id)) notFound();
  const perms = await getMyPermissions();
  if (!perms.has("staff.manage"))
    return <p>Não tens permissão para gerir a equipa.</p>;

  const [s, { roles, disciplines }, extras] = await Promise.all([
    getStaffDetail(id),
    rolesAndDisciplines(),
    getStaffExtras(id),
  ]);
  if (!s) notFound();
  const isNew = (await searchParams).nova === "1";
  const gaps = setupGaps({
    isActive: s.isActive,
    hasAgenda: s.hasAgenda,
    disciplines: s.disciplines.length,
    services: extras.myServices.length,
    hours: extras.hours.length,
  });
  const GAP_HELP: Record<string, string> = {
    especialidade:
      "Escolhe a especialidade em “Dados” e guarda: os serviços dessa especialidade ficam ligados sozinhos.",
    serviços:
      "Escolhe os serviços que faz em “Serviços e salas” (ou dá-lhe uma especialidade).",
    horário:
      "Preenche o “Horário semanal”: sem horário, todas as marcações ficam fora do horário e não aparece online.",
  };

  return (
    <div className="flex flex-col gap-6">
      <Link
        href="/definicoes/equipa"
        className="text-sm font-semibold underline"
      >
        ← Equipa
      </Link>
      <div className="flex items-center gap-3">
        <span
          aria-hidden="true"
          className="size-4 rounded-full"
          style={{ background: s.color }}
        />
        <h2 className="text-xl font-semibold">{s.fullName}</h2>
      </div>
      {gaps.length ? (
        <div
          role="alert"
          data-testid="staff-gaps"
          className="rounded-xl bg-[#fff4e5] p-4 text-sm text-[#6b3a00]"
        >
          <p className="font-semibold">
            Ainda não se podem marcar consultas com {s.displayName}. Falta:
          </p>
          <ul className="mt-1 list-disc pl-5">
            {gaps.map((g) => (
              <li key={g}>{GAP_HELP[g]}</li>
            ))}
          </ul>
        </div>
      ) : null}
      {isNew ? (
        <p
          role="status"
          className="rounded-xl bg-[#e8f4ee] p-3 text-sm text-[#1f5139]"
        >
          Pessoa adicionada. Falta enviar o convite e preencher o horário
          {s.hasAgenda
            ? " (os serviços da especialidade já ficaram ligados)"
            : ""}
          .
        </p>
      ) : null}

      <section
        aria-labelledby="acc-title"
        className="shadow-card flex flex-col gap-2 rounded-2xl bg-white p-5"
      >
        <h3 id="acc-title" className="font-semibold">
          Acesso à plataforma
        </h3>
        <p className="text-sm text-[#33475a]" data-testid="account-state">
          {ACCOUNT_TEXT[s.account]}
        </p>
        {s.isActive && s.account !== "active" ? (
          <InviteButton
            id={s.id}
            label={s.account === "none" ? "Enviar convite" : "Reenviar convite"}
          />
        ) : null}
      </section>

      <section
        aria-labelledby="data-title"
        className="shadow-card flex flex-col gap-4 rounded-2xl bg-white p-5"
      >
        <h3 id="data-title" className="font-semibold">
          Dados
        </h3>
        <StaffForm
          id={s.id}
          initial={{
            fullName: s.fullName,
            displayName: s.displayName,
            email: s.email,
            roleId: s.roleId,
            color: s.color,
            disciplines: s.disciplines,
            isActive: s.isActive,
            hasAgenda: s.hasAgenda,
            onlineBooking: s.onlineBooking,
            agendaSort: String(s.agendaSort),
            professionalId: s.professionalId ?? "",
          }}
          roles={roles}
          disciplines={disciplines}
          emailLocked={s.userId !== null}
        />
      </section>

      <section
        aria-labelledby="hours-title"
        className="shadow-card flex flex-col gap-4 rounded-2xl bg-white p-5"
      >
        <h3 id="hours-title" className="font-semibold">
          Horário semanal
        </h3>
        <HoursEditor staffId={s.id} initial={extras.hours} />
      </section>

      <section
        aria-labelledby="off-title"
        className="shadow-card flex flex-col gap-4 rounded-2xl bg-white p-5"
      >
        <h3 id="off-title" className="font-semibold">
          Ausências
        </h3>
        <TimeOffManager
          staffId={s.id}
          items={extras.timeOff}
          today={dateKeyOf(new Date())}
        />
      </section>

      <section
        aria-labelledby="svc-title"
        className="shadow-card flex flex-col gap-4 rounded-2xl bg-white p-5"
      >
        <h3 id="svc-title" className="font-semibold">
          Serviços e salas
        </h3>
        <ServicesRoomsEditor
          // Mudar a especialidade em "Dados" muda os serviços: recomeçar com os novos.
          key={[...extras.myServices].sort().join(",")}
          staffId={s.id}
          services={extras.services}
          rooms={extras.rooms}
          initialServices={extras.myServices}
          initialRooms={extras.myRooms}
        />
      </section>

      <section
        aria-labelledby="perm-title"
        className="shadow-card flex flex-col gap-4 rounded-2xl bg-white p-5"
      >
        <h3 id="perm-title" className="font-semibold">
          Acessos
        </h3>
        {s.roleId === "admin" ? (
          <p className="text-sm">O administrador tem acesso a tudo.</p>
        ) : (
          <PermissionsEditor
            key={s.roleId}
            staffId={s.id}
            roleName={roles.find((r) => r.id === s.roleId)?.name ?? s.roleId}
            permissions={extras.permissions}
            rolePerms={extras.rolePermissions[s.roleId] ?? []}
            initial={extras.overrides}
          />
        )}
      </section>
    </div>
  );
}
