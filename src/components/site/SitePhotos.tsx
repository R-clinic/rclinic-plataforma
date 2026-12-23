import type { SiteData, SitePhoto } from "@/lib/site/data";
import { photoUrl } from "@/lib/site/photos";

/** Grelha de fotografias do espaço (a primeira maior no computador). */
export function PhotoGallery({ photos }: { photos: SitePhoto[] }) {
  if (!photos.length) return null;
  return (
    <ul
      data-testid="site-photos"
      className={`m-0 grid list-none grid-cols-1 gap-4 p-0 sm:grid-cols-2 ${photos.length >= 3 ? "lg:grid-cols-3" : ""}`}
    >
      {photos.map((p, i) => (
        <li
          key={p.id}
          className={
            i === 0 && photos.length >= 3 ? "sm:col-span-2 lg:row-span-2" : ""
          }
        >
          <figure className="m-0 flex h-full flex-col gap-2">
            {/* eslint-disable-next-line @next/next/no-img-element -- já reduzida ao guardar (≤ 1600 px) */}
            <img
              src={photoUrl(p.id)}
              alt={p.alt}
              width={p.width}
              height={p.height}
              loading="lazy"
              decoding="async"
              className="shadow-card aspect-[4/3] h-full w-full flex-1 rounded-[22px] bg-[#e9e5dc] object-cover"
            />
            <figcaption className="text-sm text-[#4a5b6b]">{p.alt}</figcaption>
          </figure>
        </li>
      ))}
    </ul>
  );
}

/** Fotografia principal (no topo da página), em vez do logótipo. */
export function HeroPhoto({ photo }: { photo: SitePhoto }) {
  return (
    // eslint-disable-next-line @next/next/no-img-element -- já reduzida ao guardar (≤ 1600 px)
    <img
      data-testid="hero-photo"
      src={photoUrl(photo.id)}
      alt={photo.alt}
      width={photo.width}
      height={photo.height}
      fetchPriority="high"
      className="shadow-card aspect-[4/3] w-full max-w-[520px] rounded-[28px] bg-[#e9e5dc] object-cover"
    />
  );
}

/** Iniciais para quem ainda não tem fotografia (ex.: «Ana Silva» → «AS»). */
export function initials(name: string): string {
  const parts = name.trim().split(/\s+/).filter(Boolean);
  const first = parts[0]?.[0] ?? "";
  const last = parts.length > 1 ? (parts.at(-1)?.[0] ?? "") : "";
  return (first + last).toUpperCase();
}

/** Cartões da equipa, com fotografia (ou iniciais quando alguém tem e outros não). */
export function TeamCards({ people }: { people: SiteData["team"] }) {
  const anyPhoto = people.some((p) => p.photoId);
  return (
    <ul className="m-0 grid list-none grid-cols-[repeat(auto-fit,minmax(220px,1fr))] gap-5 p-0">
      {people.map((t) => (
        <li
          key={t.name}
          data-testid="team-card"
          className="shadow-card flex items-center gap-4 rounded-[22px] bg-white p-5"
        >
          {t.photoId ? (
            // eslint-disable-next-line @next/next/no-img-element -- já reduzida ao guardar
            <img
              src={photoUrl(t.photoId)}
              alt={`Fotografia de ${t.name}`}
              width={80}
              height={80}
              loading="lazy"
              decoding="async"
              className="size-20 shrink-0 rounded-full bg-[#e9e5dc] object-cover shadow-[0_0_0_3px_#ffffff,0_0_0_4.5px_#c89d56]"
            />
          ) : anyPhoto ? (
            <span
              aria-hidden="true"
              className="text-brand flex size-20 shrink-0 items-center justify-center rounded-full bg-[#f1f4f8] text-xl font-bold"
            >
              {initials(t.name)}
            </span>
          ) : null}
          <span className="flex min-w-0 flex-col gap-1.5">
            <span className="text-brand text-lg font-bold">{t.name}</span>
            <span className="text-sm text-[#4a5b6b]">
              {t.title ?? t.specialties.join(", ")}
            </span>
          </span>
        </li>
      ))}
    </ul>
  );
}

/**
 * Profissionais dentro da página de uma especialidade: fotografia, função, apresentação e
 * «Marcar com …» (só quem se marca online; abre a marcação já com a pessoa escolhida).
 */
export function ProfessionalCards({
  people,
  bookHref,
}: {
  people: SiteData["team"];
  bookHref: (staffId: string) => string;
}) {
  return (
    <ul className="m-0 grid list-none grid-cols-1 gap-5 p-0 md:grid-cols-2">
      {people.map((t) => (
        <li
          key={t.name}
          data-testid="professional-card"
          className="shadow-card flex flex-col gap-4 rounded-[22px] bg-white p-6 sm:p-7"
        >
          <div className="flex items-center gap-4">
            {t.photoId ? (
              // eslint-disable-next-line @next/next/no-img-element -- já reduzida ao guardar
              <img
                src={photoUrl(t.photoId)}
                alt={`Fotografia de ${t.name}`}
                width={88}
                height={88}
                loading="lazy"
                decoding="async"
                className="size-22 shrink-0 rounded-full bg-[#e9e5dc] object-cover shadow-[0_0_0_3px_#ffffff,0_0_0_4.5px_#c89d56]"
              />
            ) : (
              <span
                aria-hidden="true"
                className="text-brand flex size-22 shrink-0 items-center justify-center rounded-full bg-[#f1f4f8] text-2xl font-bold"
              >
                {initials(t.name)}
              </span>
            )}
            <span className="flex min-w-0 flex-col gap-1">
              <h3 className="text-brand m-0 text-xl font-bold">{t.name}</h3>
              <span className="text-sm text-[#4a5b6b]">
                {t.title ?? t.specialties.join(", ")}
              </span>
            </span>
          </div>
          {t.bio
            ? t.bio
                .split(/\n\s*\n/)
                .map((p) => p.trim())
                .filter(Boolean)
                .map((p) => (
                  <p
                    key={p}
                    className="m-0 text-base leading-relaxed whitespace-pre-line text-[#33475a]"
                  >
                    {p}
                  </p>
                ))
            : null}
          {t.bookingStaff ? (
            <a
              href={bookHref(t.bookingStaff)}
              data-testid="book-with"
              className="text-brand mt-auto inline-flex min-h-12 items-center self-start rounded-[14px] bg-[#f1f4f8] px-5 text-base font-bold"
            >
              Marcar com {t.name.split(" ")[0]}
            </a>
          ) : null}
        </li>
      ))}
    </ul>
  );
}
