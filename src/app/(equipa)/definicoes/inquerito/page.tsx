import type { Metadata } from "next";
import Link from "next/link";
import { SurveyQuestionsForm } from "@/components/messages/SurveyQuestionsForm";
import { getStaffSession } from "@/lib/auth/staff";
import { getMyPermissions } from "@/lib/auth/permissions";
import type { SurveyKind } from "@/lib/messages/survey";
import { createClient } from "@/lib/supabase/server";

export const metadata: Metadata = { title: "Inquérito de satisfação" };
export const instant = false;

/** Perguntas do inquérito (editar, juntar, mudar a ordem, desligar). */
export default async function SurveySettingsPage() {
  const session = await getStaffSession();
  if (session.state !== "ok") return null;
  if (!(await getMyPermissions()).has("messages.manage"))
    return <p>Não tens permissão para mudar o inquérito.</p>;
  const supabase = await createClient();
  const { data, error } = await supabase
    .from("survey_questions")
    .select("id, kind, label, is_active, is_core")
    .order("is_core", { ascending: false })
    .order("sort")
    .order("created_at");
  if (error) throw error;

  return (
    <section aria-labelledby="survey-title" className="flex flex-col gap-5">
      <div>
        <h2 id="survey-title" className="text-xl font-semibold">
          Inquérito de satisfação
        </h2>
        <p className="text-sm text-[#5b6b7a]">
          As perguntas que o cliente vê no email do inquérito. A primeira (de 0
          a 10) fica sempre; as outras podem mudar, mudar de ordem ou ser
          desligadas. As respostas antigas guardam as perguntas como estavam.
          Ligar o envio e escolher quando sai:{" "}
          <Link
            href="/definicoes/mensagens"
            className="font-semibold text-[#083050] underline"
          >
            Mensagens
          </Link>
          . Resultados:{" "}
          <Link
            href="/relatorios/inquerito"
            className="font-semibold text-[#083050] underline"
          >
            Relatórios
          </Link>
          .
        </p>
      </div>
      <SurveyQuestionsForm
        initial={(data ?? []).map((q) => ({
          id: q.id,
          kind: q.kind as SurveyKind,
          label: q.label,
          active: q.is_active,
          core: q.is_core,
        }))}
      />
    </section>
  );
}
