import type { Metadata } from "next";
import Link from "next/link";
import { ServiceForm } from "@/components/settings/ServiceForm";
import { getStaffSession } from "@/lib/auth/staff";
import { getMyPermissions } from "@/lib/auth/permissions";
import { serviceFormOptions } from "@/lib/settings/service-page";

export const metadata: Metadata = { title: "Novo serviço" };
export const instant = false;

export default async function NewServicePage() {
  const session = await getStaffSession();
  if (session.state !== "ok") return null;
  const perms = await getMyPermissions();
  if (!perms.has("catalog.manage"))
    return <p>Não tens permissão para gerir os serviços.</p>;
  const opts = await serviceFormOptions();
  return (
    <section className="flex flex-col gap-4">
      <Link
        href="/definicoes/servicos"
        className="text-sm font-semibold underline"
      >
        ← Serviços
      </Link>
      <h2 className="text-xl font-semibold">Novo serviço</h2>
      <ServiceForm
        initial={{
          disciplineId: opts.disciplines[0]?.id ?? "",
          name: "",
          durationMin: "45",
          bufferMin: "0",
          price: "",
          maxParallel: "1",
          onlineBooking: "staff_only",
          requiresConfirmation: false,
          insuranceCode: "",
          isActive: true,
        }}
        initialRooms={[]}
        initialStaff={[]}
        disciplines={opts.disciplines}
        rooms={opts.rooms}
        staff={perms.has("staff.manage") ? opts.staff : null}
      />
    </section>
  );
}
