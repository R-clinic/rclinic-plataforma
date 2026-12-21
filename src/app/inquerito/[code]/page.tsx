import type { Metadata } from "next";
import { connection } from "next/server";
import { SurveyForm } from "@/components/messages/SurveyForm";
import {
  SURVEY_CODE,
  parseSurveyQuestions,
  parseSurveyState,
  surveyResultText,
} from "@/lib/messages/survey";
import { createPublicClient } from "@/lib/supabase/public";

export const instant = false;

export const metadata: Metadata = {
  title: "Como correu?",
  robots: { index: false, follow: false },
};

/**
 * Link do inquérito de satisfação: abre sem entrar e não mostra nada sobre a consulta
 * nem sobre o cliente (quem tiver o link vê a página).
 */
export default async function SurveyPage({
  params,
}: PageProps<"/inquerito/[code]">) {
  await connection();
  const { code } = await params;
  const { data } = SURVEY_CODE.test(code)
    ? await createPublicClient().rpc("survey_info", { p_code: code })
    : { data: null };
  const state = parseSurveyState(data?.[0]?.state);
  const questions = parseSurveyQuestions(data?.[0]?.questions);

  return (
    <main className="mx-auto flex w-full max-w-lg flex-1 flex-col gap-5 px-4 py-10">
      {/* eslint-disable-next-line @next/next/no-img-element -- SVG estático */}
      <img
        src="/brand/logo-horizontal.svg"
        alt="Rclinic"
        width={378}
        height={142}
        className="h-9 w-auto self-start"
      />
      <h1 className="text-2xl font-bold tracking-tight text-[#083050]">
        Como correu?
      </h1>
      {state === "open" ? (
        <SurveyForm code={code} questions={questions} />
      ) : (
        <p
          role="status"
          data-testid="survey-result"
          className="shadow-card rounded-[22px] bg-white p-5 text-lg"
        >
          {surveyResultText(state)}
        </p>
      )}
    </main>
  );
}
