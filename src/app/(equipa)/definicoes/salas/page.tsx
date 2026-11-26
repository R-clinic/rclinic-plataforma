import type { Metadata } from "next";
import { RoomsEditor } from "@/components/settings/RoomsEditor";
import { getStaffSession } from "@/lib/auth/staff";
import { getMyPermissions } from "@/lib/auth/permissions";
import { listRooms } from "@/lib/settings/queries";

export const metadata: Metadata = { title: "Salas" };
export const instant = false;

export default async function RoomsPage() {
  const session = await getStaffSession();
  if (session.state !== "ok") return null;
  const perms = await getMyPermissions();
  if (!perms.has("catalog.manage"))
    return <p>Não tens permissão para gerir as salas.</p>;
  return (
    <section aria-labelledby="rooms-title" className="flex flex-col gap-4">
      <h2 id="rooms-title" className="text-xl font-semibold">
        Salas
      </h2>
      <RoomsEditor rooms={await listRooms()} />
    </section>
  );
}
