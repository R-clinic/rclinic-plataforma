import type { Metadata } from "next";
import { LaunchChecklist } from "@/components/launch/LaunchChecklist";
import { AppErrorsList } from "@/components/launch/AppErrorsList";
import { getStaffSession } from "@/lib/auth/staff";
import { getMyPermissions } from "@/lib/auth/permissions";
import {
  buildChecklist,
  progress,
  type LaunchStatus,
  type ManualTask,
} from "@/lib/launch/checklist";
import { envFlagsFrom } from "@/lib/launch/env";
import { createClient } from "@/lib/supabase/server";

export const metadata: Metadata = { title: "Pronto para arrancar?" };
export const instant = false;

export default async function LaunchPage() {
  const session = await getStaffSession();
  if (session.state !== "ok") return null;
  const perms = await getMyPermissions();
  if (!perms.has("system.status"))
    return <p>Não tens permissão para ver esta página.</p>;
  const supabase = await createClient();
  const [{ data: status }, { data: tasks }, { data: errors }] =
    await Promise.all([
      supabase.rpc("launch_status"),
      supabase.from("launch_tasks").select("key, done, note, updated_at"),
      supabase
        .from("app_errors")
        .select(
          "id, day, source, route, error_name, message, digest, hits, last_at, seen_at",
        )
        .order("day", { ascending: false })
        .order("last_at", { ascending: false })
        .limit(100),
    ]);
  if (!status) return <p>Não foi possível ler o estado da plataforma.</p>;
  const manual: Record<string, ManualTask> = Object.fromEntries(
    (tasks ?? []).map((t) => [
      t.key,
      { done: t.done, note: t.note, at: t.updated_at },
    ]),
  );
  const sections = buildChecklist(
    envFlagsFrom(),
    status as unknown as LaunchStatus,
    manual,
  );
  const p = progress(sections);

  return (
    <section aria-labelledby="launch-title" className="flex flex-col gap-6">
      <div className="flex flex-col gap-2">
        <h2 id="launch-title" className="text-xl font-semibold">
          Pronto para arrancar?
        </h2>
        <p className="text-sm text-[#5b6b7a]">
          O que falta para trocar o Zappy pela plataforma. Os passos com o botão
          «Feito» marcam-se aqui; os outros verificam-se sozinhos.
        </p>
      </div>
      <LaunchChecklist sections={sections} done={p.done} total={p.total} />
      <AppErrorsList errors={errors ?? []} />
    </section>
  );
}
