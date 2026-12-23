import { SiteArticlesEditor } from "@/components/settings/SiteArticlesEditor";
import { dateKeyOf } from "@/lib/time/lisbon";
import Link from "next/link";
import type { Metadata } from "next";
import { GoogleReviewsForm } from "@/components/settings/GoogleReviewsForm";
import { SiteInfoForm } from "@/components/settings/SiteInfoForm";
import { SiteTeamEditor } from "@/components/settings/SiteTeamEditor";
import { SiteFaqEditor } from "@/components/settings/SiteFaqEditor";
import { SitePhotosEditor } from "@/components/settings/SitePhotosEditor";
import { SiteHighlightsEditor } from "@/components/settings/SiteHighlightsEditor";
import { getStaffSession } from "@/lib/auth/staff";
import { getMyPermissions } from "@/lib/auth/permissions";
import { createClient } from "@/lib/supabase/server";
import { formatPhonePt } from "@/lib/site/format";
import { hostsFrom } from "@/lib/site/hosts";
import { clean } from "@/lib/supabase/env";

export const metadata: Metadata = { title: "Site da clínica" };
export const instant = false;

export default async function SiteSettingsPage() {
  const session = await getStaffSession();
  if (session.state !== "ok") return null;
  const perms = await getMyPermissions();
  if (!perms.has("site.manage"))
    return <p>Não tens permissão para mudar o site.</p>;
  const supabase = await createClient();
  const [
    { data: s },
    { data: staff },
    { data: highlights },
    { data: photos },
    { data: disciplines },
    { data: faqs },
    { data: articles },
  ] = await Promise.all([
    supabase.from("site_settings").select("*").single(),
    supabase
      .from("staff_members")
      .select(
        "id, full_name, show_on_site, site_title, site_bio, online_booking, has_agenda",
      )
      .eq("is_active", true)
      .order("full_name"),
    supabase
      .from("site_highlights")
      .select("id, title, body, is_active")
      .order("sort")
      .order("created_at"),
    supabase
      .from("site_photos")
      .select("id, kind, staff_id, discipline_id, alt, is_active")
      .order("sort")
      .order("created_at"),
    supabase
      .from("disciplines")
      .select("id, name")
      .eq("is_active", true)
      .order("sort"),
    supabase
      .from("site_faqs")
      .select("id, question, answer, discipline_id, is_active")
      .order("sort")
      .order("created_at"),
    supabase
      .from("site_articles")
      .select(
        "id, slug, title, summary, body, discipline_id, published_on, is_active",
      )
      .order("published_on", { ascending: false })
      .order("created_at", { ascending: false }),
  ]);
  const teamPhoto = new Map(
    (photos ?? [])
      .filter((p) => p.kind === "team" && p.is_active && p.staff_id)
      .map((p) => [p.staff_id!, p.id]),
  );
  if (!s) return <p>Não foi possível ler os dados do site.</p>;
  const hosts = hostsFrom(clean(process.env.NEXT_PUBLIC_SITE_URL));
  // Sem domínio próprio (local, pré-visualização) o site está na raiz do mesmo endereço.
  const site = hosts ? `https://${hosts.site[0]}` : "/";

  return (
    <div className="flex flex-col gap-10">
      <section
        aria-labelledby="site-info-title"
        className="flex flex-col gap-4"
      >
        <div className="flex flex-wrap items-baseline justify-between gap-2">
          <h2 id="site-info-title" className="text-xl font-semibold">
            Dados da clínica no site
          </h2>
          {site && (
            <a
              href={site}
              target="_blank"
              rel="noreferrer"
              className="text-sm font-semibold underline"
            >
              Abrir o site
            </a>
          )}
        </div>
        <p className="text-muted text-sm">
          O site só mostra o que estiver preenchido. Nada de dados de clientes
          aqui.
        </p>
        <SiteInfoForm
          initial={{
            address: s.address ?? "",
            postalCode: s.postal_code ?? "",
            city: s.city,
            phone: formatPhonePt(s.phone_e164) ?? "",
            email: s.email ?? "",
            openingHours: s.opening_hours ?? "",
            mapsUrl: s.maps_url ?? "",
            companyName: s.company_name ?? "",
            nif: s.nif ?? "",
            ersNumber: s.ers_number ?? "",
            pilatesInfo: s.pilates_info ?? "",
          }}
        />
      </section>

      <section
        aria-labelledby="site-highlights-title"
        className="flex flex-col gap-4"
      >
        <h2 id="site-highlights-title" className="text-xl font-semibold">
          O que nos distingue
        </h2>
        <p className="text-muted text-sm">
          Pontos curtos na página inicial sobre a forma como a clínica trabalha.
          Só informação factual, sem promessas de resultados nem comparações com
          outras clínicas. Os textos de cada especialidade («Em que podemos
          ajudar» e «Como trabalhamos») mudam-se em{" "}
          <Link href="/definicoes/servicos" className="font-semibold underline">
            Serviços → Especialidades
          </Link>
          .
        </p>
        <SiteHighlightsEditor
          rows={(highlights ?? []).map((h) => ({
            id: h.id,
            title: h.title,
            body: h.body,
            isActive: h.is_active,
          }))}
        />
      </section>

      <section aria-labelledby="site-faq-title" className="flex flex-col gap-4">
        <h2 id="site-faq-title" className="text-xl font-semibold">
          Perguntas frequentes
        </h2>
        <p className="text-muted text-sm">
          Perguntas sobre como funciona a clínica (marcar, pagar, desmarcar), na
          página inicial ou na de uma especialidade. Só informação factual, sem
          promessas de resultados. Desliga-se a que já não se quer.
        </p>
        <SiteFaqEditor
          rows={(faqs ?? []).map((f) => ({
            id: f.id,
            question: f.question,
            answer: f.answer,
            disciplineId: f.discipline_id ?? "",
            isActive: f.is_active,
          }))}
          disciplines={disciplines ?? []}
        />
      </section>

      <section
        aria-labelledby="site-articles-title"
        className="flex flex-col gap-4"
      >
        <h2 id="site-articles-title" className="text-xl font-semibold">
          Conselhos e novidades
        </h2>
        <p className="text-muted text-sm">
          Artigos curtos da equipa em /conselhos (e na página da especialidade
          escolhida). Só informação geral e factual: sem promessas de
          resultados, sem casos de clientes. O endereço sai do título e não muda
          depois. Esconde-se o que já não se quer (nunca se apaga).
        </p>
        <SiteArticlesEditor
          rows={(articles ?? []).map((a) => ({
            id: a.id,
            slug: a.slug,
            title: a.title,
            summary: a.summary,
            body: a.body,
            disciplineId: a.discipline_id ?? "",
            publishedOn: a.published_on,
            isActive: a.is_active,
          }))}
          disciplines={disciplines ?? []}
          today={dateKeyOf(new Date())}
          siteBase={site === "/" ? "" : site}
        />
      </section>

      <section
        aria-labelledby="site-photos-title"
        className="flex flex-col gap-4"
      >
        <h2 id="site-photos-title" className="text-xl font-semibold">
          Fotografias do espaço
        </h2>
        <p className="text-muted text-sm">
          Aparecem na página inicial ou na página de uma especialidade. Nunca
          com clientes. As fotografias da equipa ficam em «Equipa no site», mais
          abaixo. Não se apagam: esconde-se a que já não se quer.
        </p>
        <SitePhotosEditor
          rows={(photos ?? [])
            .filter((p) => p.kind === "space")
            .map((p) => ({
              id: p.id,
              alt: p.alt,
              disciplineId: p.discipline_id,
              isActive: p.is_active,
            }))}
          disciplines={disciplines ?? []}
        />
      </section>

      <section
        aria-labelledby="google-reviews-title"
        className="flex flex-col gap-4"
      >
        <h2 id="google-reviews-title" className="text-xl font-semibold">
          Avaliações do Google
        </h2>
        <p className="text-muted text-sm">
          A secção «O que dizem de nós» mostra as avaliações tal como estão no
          Google, também as menos positivas. Antes de ligar, confirmar com o
          jurista as regras da publicidade em saúde (dúvida 37).
        </p>
        <GoogleReviewsForm
          initial={{
            enabled: s.google_reviews_enabled,
            placeId: s.google_place_id ?? "",
          }}
          hasKey={Boolean(clean(process.env.GOOGLE_PLACES_API_KEY))}
        />
      </section>

      <section
        aria-labelledby="team-site-title"
        className="flex flex-col gap-4"
      >
        <h2 id="team-site-title" className="text-xl font-semibold">
          Equipa no site
        </h2>
        <p className="text-muted text-sm">
          Escolhe quem aparece na secção “A equipa”, a função mostrada e a
          fotografia. Pede autorização a cada pessoa antes de a mostrar.
        </p>
        <SiteTeamEditor
          staff={(staff ?? []).map((m) => ({
            id: m.id,
            name: m.full_name,
            show: m.show_on_site,
            title: m.site_title ?? "",
            bio: m.site_bio ?? "",
            bookable: m.online_booking && m.has_agenda,
            photoId: teamPhoto.get(m.id) ?? null,
          }))}
        />
      </section>
    </div>
  );
}
