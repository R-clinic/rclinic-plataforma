import { formatLongDateTime } from "@/lib/time/format";
import { randomUUID } from "node:crypto";
import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import { BookingWizard } from "@/components/portal/BookingWizard";
import { getPortalSession, portalIsOpen } from "@/lib/portal/session";
import { myAppointments, portalServices } from "@/lib/portal/queries";
import { bookingDays } from "@/lib/portal/rules";
import { loadBookingPayInfo } from "@/lib/payments/queries";
import { isUuid } from "@/lib/agenda/booking";
import { dateKeyOf } from "@/lib/time/lisbon";
import { loadSite } from "@/lib/site/data";
import { SPECIALTY_SLUG } from "@/lib/site/format";

export const metadata: Metadata = { title: "Marcar" };
export const instant = false;

export default async function BookPage({
  searchParams,
}: PageProps<"/cliente/marcar">) {
  const session = await getPortalSession();
  if (session.state !== "ok") redirect("/cliente");
  if (!(await portalIsOpen())) redirect("/cliente");

  const sp = await searchParams;
  const reId =
    typeof sp.reagendar === "string" && isUuid(sp.reagendar)
      ? sp.reagendar
      : null;
  // Vindo do site («Marcar fisioterapia»): ?especialidade=fisioterapia.
  const wanted =
    !reId &&
    typeof sp.especialidade === "string" &&
    SPECIALTY_SLUG.test(sp.especialidade)
      ? sp.especialidade
      : null;
  // «Marcar com …» na página da especialidade: ?profissional=<id>.
  const wantedStaff =
    wanted && typeof sp.profissional === "string" && isUuid(sp.profissional)
      ? sp.profissional
      : null;
  const [services, items, payInfo, site] = await Promise.all([
    portalServices(),
    reId ? myAppointments() : [],
    reId ? null : loadBookingPayInfo(),
    wanted ? loadSite() : null,
  ]);
  const discipline =
    site?.disciplines.find((d) => d.slug === wanted)?.name ?? null;

  let reschedule: { id: string; serviceId: string; label: string } | undefined;
  if (reId) {
    const a = items.find((x) => x.id === reId);
    if (!a || !a.canChange) {
      return (
        <p>
          Esta marcação já não pode ser mudada online.{" "}
          <Link href="/cliente" className="font-semibold underline">
            Voltar
          </Link>
        </p>
      );
    }
    reschedule = {
      id: a.id,
      serviceId: a.serviceId,
      label: `${a.serviceName}, ${formatLongDateTime(new Date(a.startsAt))}`,
    };
  }

  return (
    <>
      <h1 className="text-2xl font-semibold">
        {reschedule ? "Mudar de hora" : "Marcar"}
      </h1>
      <BookingWizard
        // Nova chave em cada visita: o formulário começa sempre do zero.
        key={randomUUID()}
        services={services}
        days={bookingDays(dateKeyOf(new Date()), 60)}
        reschedule={reschedule}
        payInfo={payInfo}
        discipline={discipline}
        preferredStaff={discipline ? wantedStaff : null}
      />
    </>
  );
}
