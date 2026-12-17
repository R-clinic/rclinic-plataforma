import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { ServiceForm } from "@/components/settings/ServiceForm";
import { getStaffSession } from "@/lib/auth/staff";
import { getMyPermissions } from "@/lib/auth/permissions";
import { isUuid } from "@/lib/agenda/booking";
import { getService } from "@/lib/settings/queries";
import { serviceFormOptions } from "@/lib/settings/service-page";

export const metadata: Metadata = { title: "Serviço" };
export const instant = false;

/** 3550 → "35,50" (para o campo de texto). */
function centsToInput(c: number) {
  return c ? (c / 100).toFixed(2).replace(".", ",").replace(",00", "") : "";
}

export default async function ServicePage({
  params,
  searchParams,
}: PageProps<"/definicoes/servicos/[id]">) {
  const session = await getStaffSession();
  if (session.state !== "ok") return null;
  const { id } = await params;
  if (!isUuid(id)) notFound();
  const perms = await getMyPermissions();
  if (!perms.has("catalog.manage"))
    return <p>Não tens permissão para gerir os serviços.</p>;
  const [svc, opts] = await Promise.all([getService(id), serviceFormOptions()]);
  if (!svc) notFound();
  const saved = (await searchParams).guardado === "1";

  return (
    <section className="flex flex-col gap-4">
      <Link
        href="/definicoes/servicos"
        className="text-sm font-semibold underline"
      >
        ← Serviços
      </Link>
      <h2 className="text-xl font-semibold">{svc.name}</h2>
      {saved ? (
        <p
          role="status"
          className="rounded-xl bg-[#e8f4ee] p-3 text-sm text-[#1f5139]"
        >
          Serviço criado.
        </p>
      ) : null}
      <ServiceForm
        id={svc.id}
        initial={{
          disciplineId: svc.disciplineId,
          name: svc.name,
          durationMin: String(svc.durationMin),
          bufferMin: String(svc.bufferMin),
          price: centsToInput(svc.priceCents),
          maxParallel: String(svc.maxParallel),
          onlineBooking: svc.onlineBooking,
          requiresConfirmation: svc.requiresConfirmation,
          insuranceCode: svc.insuranceCode ?? "",
          isActive: svc.isActive,
        }}
        initialRooms={svc.rooms}
        initialStaff={svc.staff}
        disciplines={opts.disciplines}
        rooms={opts.rooms}
        staff={perms.has("staff.manage") ? opts.staff : null}
      />
    </section>
  );
}
