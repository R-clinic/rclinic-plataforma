"use client";

import { useEffect, useRef, useState } from "react";
import {
  filledStars,
  formatRating,
  reviewCountText,
  starsLabel,
  type GoogleReview,
  type GoogleReviews as Data,
} from "@/lib/site/reviews";

type State =
  | { kind: "waiting" }
  | { kind: "loading" }
  | { kind: "ok"; data: Data }
  | { kind: "hidden" };

const AVATAR = ["#5c7a99", "#8a6d3b", "#3f6b5c", "#6d5a8a", "#8a4f4f"];
const card =
  "flex flex-col gap-3 rounded-[22px] bg-white p-6 shadow-[0_1px_2px_rgba(8,48,80,0.05),0_14px_34px_rgba(8,48,80,0.06)]";

function Stars({ n, size }: { n: number; size: "lg" | "sm" }) {
  const full = filledStars(n);
  return (
    <span
      aria-hidden="true"
      className={`tracking-[2px] ${size === "lg" ? "text-[22px]" : "text-[17px]"}`}
    >
      <span className="text-[#c89d56]">{"★".repeat(full)}</span>
      <span className="text-[#e6e2d9]">{"★".repeat(5 - full)}</span>
    </span>
  );
}

function ReviewCard({ r, i }: { r: GoogleReview; i: number }) {
  const [open, setOpen] = useState(false);
  const long = (r.text?.length ?? 0) > 220;
  const name = (
    <span className="text-brand font-bold" translate="no">
      {r.author}
    </span>
  );
  return (
    <li className={card} data-testid="google-review">
      <div className="flex items-center gap-3">
        <span
          aria-hidden="true"
          className="flex size-[42px] shrink-0 items-center justify-center rounded-full font-bold text-white"
          style={{ background: AVATAR[i % AVATAR.length] }}
        >
          {r.author.charAt(0).toUpperCase()}
        </span>
        <div className="flex min-w-0 flex-col">
          {r.authorUrl ? (
            <a
              href={r.authorUrl}
              target="_blank"
              rel="noopener noreferrer nofollow"
              className="truncate no-underline hover:underline"
            >
              {name}
            </a>
          ) : (
            name
          )}
          {r.when ? (
            <span className="text-[13px] text-[#5b6b7a]">{r.when}</span>
          ) : null}
        </div>
      </div>
      <span role="img" aria-label={starsLabel(r.rating)}>
        <Stars n={r.rating} size="sm" />
      </span>
      {r.text ? (
        <p
          className={`m-0 text-[15px] leading-relaxed whitespace-pre-line text-[#33475a] ${long && !open ? "line-clamp-5" : ""}`}
        >
          {r.text}
        </p>
      ) : null}
      {long ? (
        <button
          type="button"
          onClick={() => setOpen((o) => !o)}
          className="text-brand self-start text-sm font-bold"
          aria-expanded={open}
        >
          {open ? "Ler menos" : "Ler mais"}
        </button>
      ) : null}
    </li>
  );
}

/**
 * «O que dizem de nós»: avaliações do Google pedidas ao servidor quando a secção se
 * aproxima do ecrã (não se guardam). Se falhar ou não houver avaliações, desaparece.
 */
export function GoogleReviews() {
  const ref = useRef<HTMLElement>(null);
  const [state, setState] = useState<State>({ kind: "waiting" });

  useEffect(() => {
    const el = ref.current;
    if (!el || state.kind !== "waiting") return;
    const load = () => {
      setState({ kind: "loading" });
      fetch("/api/avaliacoes", { cache: "no-store" })
        .then((r) => (r.ok ? r.json() : null))
        .then((d: (Data & { ok: boolean }) | null) =>
          setState(
            d?.ok && (d.reviews.length || d.count)
              ? { kind: "ok", data: d }
              : { kind: "hidden" },
          ),
        )
        .catch(() => setState({ kind: "hidden" }));
    };
    if (typeof IntersectionObserver === "undefined") {
      load();
      return;
    }
    const io = new IntersectionObserver(
      (entries) => {
        if (entries.some((e) => e.isIntersecting)) {
          io.disconnect();
          load();
        }
      },
      { rootMargin: "400px 0px" },
    );
    io.observe(el);
    return () => io.disconnect();
  }, [state.kind]);

  if (state.kind === "hidden") return null;
  const data = state.kind === "ok" ? state.data : null;

  return (
    <section
      ref={ref}
      aria-label="Avaliações"
      className="w-full bg-[#f4f3ef]"
      data-testid="google-reviews"
      data-state={state.kind}
    >
      <div className="mx-auto flex max-w-[1200px] flex-col gap-7 px-4 py-16 sm:px-6 sm:py-[72px]">
        <div className="flex flex-col gap-2.5">
          <p className="m-0 flex items-center gap-3 text-xs font-bold tracking-[0.18em] text-[#7a5a22] uppercase">
            <span aria-hidden="true" className="h-px w-7 bg-[#c89d56]" />
            Avaliações
          </p>
          <h2 className="text-brand m-0 text-3xl font-bold sm:text-4xl">
            O que dizem de nós
          </h2>
        </div>

        {data ? (
          <>
            <div className="flex flex-wrap items-center gap-x-7 gap-y-5 rounded-[22px] bg-white p-6 shadow-[0_1px_2px_rgba(8,48,80,0.05),0_14px_34px_rgba(8,48,80,0.06)] sm:px-7">
              {data.rating !== null ? (
                <span
                  className="text-brand text-5xl leading-none font-extrabold tracking-tight sm:text-[56px]"
                  data-testid="google-rating"
                >
                  {formatRating(data.rating)}
                </span>
              ) : null}
              <div className="flex flex-col gap-1.5">
                {data.rating !== null ? (
                  <span role="img" aria-label={starsLabel(data.rating)}>
                    <Stars n={data.rating} size="lg" />
                  </span>
                ) : null}
                <span className="text-[15px] text-[#4a5b6b]">
                  {data.count ? (
                    <>
                      Média de <strong>{reviewCountText(data.count)}</strong>{" "}
                      no{" "}
                    </>
                  ) : (
                    "Avaliações no "
                  )}
                  <strong translate="no" className="text-[#33475a]">
                    Google Maps
                  </strong>
                </span>
              </div>
              <div className="flex w-full flex-wrap gap-2.5 sm:ml-auto sm:w-auto">
                <a
                  href={data.writeUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="text-brand inline-flex min-h-11 flex-1 items-center justify-center rounded-[12px] bg-[#f1f4f8] px-5 text-[15px] font-bold whitespace-nowrap sm:flex-none"
                >
                  Deixar uma avaliação
                </a>
                <a
                  href={data.allUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="bg-brand inline-flex min-h-11 flex-1 items-center justify-center rounded-[12px] px-5 text-[15px] font-bold whitespace-nowrap text-white shadow-[0_6px_14px_rgba(8,48,80,0.22)] sm:flex-none"
                >
                  Ver todas no Google ↗
                </a>
              </div>
            </div>

            {data.reviews.length ? (
              <ul className="m-0 grid list-none grid-cols-[repeat(auto-fit,minmax(280px,1fr))] gap-5 p-0">
                {data.reviews.map((r, i) => (
                  <ReviewCard key={`${r.author}-${i}`} r={r} i={i} />
                ))}
              </ul>
            ) : null}

            <p className="m-0 max-w-[760px] text-sm leading-normal text-[#5b6b7a]">
              Avaliações publicadas no <span translate="no">Google Maps</span>,
              tal como foram escritas e pela ordem do Google. Veja todas,
              incluindo as menos positivas, no Google.
            </p>
          </>
        ) : (
          <div
            aria-hidden="true"
            className="grid grid-cols-[repeat(auto-fit,minmax(280px,1fr))] gap-5"
          >
            {[0, 1, 2].map((i) => (
              <div key={i} className={`${card} h-48 animate-pulse`} />
            ))}
          </div>
        )}
      </div>
    </section>
  );
}
