import type { Metadata } from "next";
import Link from "next/link";
import { ClockKiosk, type KioskPerson } from "@/components/hr/ClockKiosk";
import { getStaffSession } from "@/lib/auth/staff";
import { createClient } from "@/lib/supabase/server";
import type { ClockKind } from "@/lib/hr/time";

export const metadata: Metadata = { title: "Picar o ponto" };
export const instant = false;

/** Ecrã do aparelho da clínica: cada pessoa escolhe o nome e pica com o PIN. */
export default async function KioskPage() {
  const session = await getStaffSession();
  if (session.state !== "ok") return null;
  const supabase = await createClient();
  const [{ data: list }, { data: settings }] = await Promise.all([
    supabase.rpc("clock_staff_list"),
    supabase.from("hr_settings").select("require_location").single(),
  ]);
  const people: KioskPerson[] = (list ?? []).map((p) => ({
    id: p.id,
    name: p.name,
    color: p.color,
    hasPin: p.has_pin,
    lastKind: (p.last_kind as ClockKind | null) ?? null,
    lastAt: p.last_at,
  }));
  return (
    <main className="mx-auto flex w-full max-w-5xl flex-1 flex-col gap-5 px-4 py-6 sm:px-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h1 className="text-2xl font-semibold">Picar o ponto</h1>
        <Link href="/ponto/meu" className="text-sm font-semibold underline">
          O meu ponto e férias
        </Link>
      </div>
      <ClockKiosk
        people={people}
        mode="kiosk"
        requireLocation={settings?.require_location ?? false}
      />
    </main>
  );
}
