import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { getPortalSession } from "@/lib/portal/session";
import { createClient } from "@/lib/supabase/server";
import { doseText } from "@/lib/clinical/exercises";
import type { ExerciseItem } from "@/lib/clinical/types";

export const metadata: Metadata = { title: "Os meus exercícios" };
export const instant = false;

type Plan = {
  id: string;
  title: string;
  notes: string | null;
  professional: string;
  updated_at: string;
  items: ExerciseItem[];
};

const day = new Intl.DateTimeFormat("pt-PT", {
  timeZone: "Europe/Lisbon",
  day: "2-digit",
  month: "2-digit",
  year: "numeric",
});

/** Exercícios que o profissional deixou ao utente (só os planos ativos). */
export default async function MyExercisesPage() {
  const session = await getPortalSession();
  if (session.state !== "ok") redirect("/cliente");
  const supabase = await createClient();
  const { data } = await supabase.rpc("portal_exercise_plans");
  const plans = (data ?? []) as unknown as Plan[];

  return (
    <>
      <h1 className="text-2xl font-semibold">Os meus exercícios</h1>
      {plans.length ? (
        plans.map((p) => (
          <section
            key={p.id}
            aria-label={p.title}
            className="flex flex-col gap-3 rounded-2xl border border-[#e3e7ec] bg-white p-5"
          >
            <div>
              <h2 className="text-lg font-semibold">{p.title}</h2>
              <p className="text-muted text-sm">
                De {p.professional} · atualizado a{" "}
                {day.format(new Date(p.updated_at))}
              </p>
            </div>
            {p.notes ? (
              <p className="rounded-xl bg-[#fbf6ec] p-3 text-sm whitespace-pre-wrap">
                {p.notes}
              </p>
            ) : null}
            <ol className="flex flex-col gap-3">
              {p.items.map((i, k) => (
                <li
                  key={i.id ?? k}
                  className="flex flex-col gap-1 border-t border-[#e3e7ec] pt-3"
                >
                  <span className="font-semibold">
                    {k + 1}. {i.name}
                  </span>
                  {doseText(i) ? (
                    <span className="text-sm font-semibold text-[#083050]">
                      {doseText(i)}
                    </span>
                  ) : null}
                  {i.instructions ? (
                    <p className="text-sm whitespace-pre-wrap">
                      {i.instructions}
                    </p>
                  ) : null}
                  {i.notes ? (
                    <p className="text-muted text-sm">{i.notes}</p>
                  ) : null}
                  {i.video_url ? (
                    <a
                      href={i.video_url}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="text-sm font-semibold underline"
                    >
                      Ver o vídeo
                    </a>
                  ) : null}
                </li>
              ))}
            </ol>
          </section>
        ))
      ) : (
        <p className="text-muted">
          Ainda não tem exercícios. Quando o seu profissional lhe deixar um
          plano, aparece aqui.
        </p>
      )}
      <p className="text-muted text-xs">
        Se sentir dor forte ou algo diferente do habitual, pare e fale com a
        clínica.
      </p>
    </>
  );
}
