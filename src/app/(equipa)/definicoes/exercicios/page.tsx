import type { Metadata } from "next";
import { ExerciseLibraryEditor } from "@/components/settings/ExerciseLibraryEditor";
import { getStaffSession } from "@/lib/auth/staff";
import { getMyPermissions } from "@/lib/auth/permissions";
import { loadExerciseLibrary } from "@/lib/clinical/queries";

export const metadata: Metadata = { title: "Biblioteca de exercícios" };
export const instant = false;

export default async function ExerciseLibraryPage() {
  const session = await getStaffSession();
  if (session.state !== "ok") return null;
  const perms = await getMyPermissions();
  if (!perms.has("catalog.manage") || !perms.has("clinical.access"))
    return (
      <p>
        A biblioteca de exercícios é gerida por quem tem acesso às fichas
        clínicas e ao catálogo.
      </p>
    );
  return <ExerciseLibraryEditor rows={await loadExerciseLibrary(true)} />;
}
