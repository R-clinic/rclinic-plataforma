import type { Metadata } from "next";
import { SingleSessionForm } from "@/components/pilates/SingleSessionForm";
import { getStaffSession } from "@/lib/auth/staff";
import { getMyPermissions } from "@/lib/auth/permissions";
import { loadTemplateOptions } from "@/lib/pilates/queries";
import { readSlotPreset, singleFromSlot } from "@/lib/pilates/slot";
import { dateKeyOf } from "@/lib/time/lisbon";

export const metadata: Metadata = { title: "Pilates — aula só neste dia" };
export const instant = false;

export default async function PilatesSingleSessionPage({
  searchParams,
}: PageProps<"/aulas/nova">) {
  const session = await getStaffSession();
  if (session.state !== "ok") return null;
  const perms = await getMyPermissions();
  if (!perms.has("pilates.manage"))
    return <p>Não tens permissão para criar aulas.</p>;
  const today = dateKeyOf(new Date());
  const preset = readSlotPreset(await searchParams);
  const options = await loadTemplateOptions();
  const day = preset.day ?? today;
  return (
    <SingleSessionForm
      initial={singleFromSlot(preset, options, today)}
      options={options}
      today={today}
      backHref={`/aulas?semana=${day}`}
    />
  );
}
