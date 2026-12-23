"use client";

import { useEffect, useId, useState, useTransition } from "react";
import {
  addSitePhoto,
  moveSitePhoto,
  updateSitePhoto,
} from "@/app/(equipa)/definicoes/site/actions";
import { ALT_MAX, SPACE_PHOTOS_MAX } from "@/lib/site/photos";
import { resizePhoto } from "@/lib/site/resize-photo";
import {
  btnPrimary,
  btnSecondary,
  inputCls,
  SaveMessage,
  useSave,
} from "./useSave";

export type PhotoRow = {
  id: string;
  alt: string;
  disciplineId: string | null;
  isActive: boolean;
};
type Discipline = { id: string; name: string };

/** Endereço da fotografia para a equipa (também as escondidas). */
export const staffPhotoUrl = (id: string) => `/definicoes/site/foto/${id}`;

/** Escolher uma fotografia: reduz-se logo no navegador e mostra-se como vai ficar. */
export function usePickedPhoto() {
  const [picked, setPicked] = useState<{ blob: Blob; url: string } | null>(
    null,
  );
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  useEffect(
    () => () => (picked ? URL.revokeObjectURL(picked.url) : undefined),
    [picked],
  );
  const pick = async (file: File | undefined) => {
    setError(null);
    setPicked(null);
    if (!file) return;
    setBusy(true);
    try {
      const r = await resizePhoto(file);
      setPicked({ blob: r.blob, url: URL.createObjectURL(r.blob) });
    } catch (e) {
      setError(e instanceof Error ? e.message : "Fotografia inválida.");
    } finally {
      setBusy(false);
    }
  };
  return { picked, error, busy, pick, reset: () => setPicked(null) };
}

function PlaceSelect({
  id,
  value,
  onChange,
  disciplines,
}: {
  id: string;
  value: string;
  onChange: (v: string) => void;
  disciplines: Discipline[];
}) {
  return (
    <select
      id={id}
      className={inputCls}
      value={value}
      onChange={(e) => onChange(e.target.value)}
    >
      <option value="">Página inicial</option>
      {disciplines.map((d) => (
        <option key={d.id} value={d.id}>
          Página de {d.name}
        </option>
      ))}
    </select>
  );
}

function AddPhotoForm({ disciplines }: { disciplines: Discipline[] }) {
  const uid = useId();
  const photo = usePickedPhoto();
  const [alt, setAlt] = useState("");
  const [place, setPlace] = useState("");
  const [inputKey, setInputKey] = useState(0);
  const { msg, pending, run, clear } = useSave();
  return (
    <form
      data-testid="photo-add"
      className="flex flex-col gap-3 rounded-xl border border-[#ece9e2] p-4"
      onSubmit={(e) => {
        e.preventDefault();
        if (!photo.picked) return;
        const fd = new FormData();
        fd.set("kind", "space");
        fd.set("file", photo.picked.blob, "foto.jpg");
        fd.set("alt", alt);
        fd.set("disciplineId", place);
        run(async () => {
          const r = await addSitePhoto(fd);
          if (r.ok) {
            photo.reset();
            setAlt("");
            setInputKey((k) => k + 1);
          }
          return r;
        });
      }}
    >
      <div className="flex flex-col gap-1 text-sm">
        <label htmlFor={`${uid}-f`} className="font-semibold">
          Fotografia
        </label>
        <input
          key={inputKey}
          id={`${uid}-f`}
          type="file"
          accept="image/jpeg,image/png,image/webp,image/heic"
          className="text-sm"
          onChange={(e) => {
            clear();
            void photo.pick(e.target.files?.[0]);
          }}
        />
        <span className="text-[#5b6b7a]">
          Fica com até 1600 px e sem os dados da câmara (localização). Sem
          clientes nas fotografias.
        </span>
      </div>
      {photo.busy ? <p className="text-sm">A preparar a fotografia…</p> : null}
      {photo.error ? (
        <p role="alert" className="text-sm text-[#8a1c1c]">
          {photo.error}
        </p>
      ) : null}
      {photo.picked ? (
        // eslint-disable-next-line @next/next/no-img-element -- pré-visualização local (blob:)
        <img
          src={photo.picked.url}
          alt="Pré-visualização"
          data-testid="photo-preview"
          className="max-h-56 w-fit rounded-xl object-contain"
        />
      ) : null}
      <div className="flex flex-col gap-1 text-sm">
        <label htmlFor={`${uid}-a`} className="font-semibold">
          O que mostra
        </label>
        <input
          id={`${uid}-a`}
          className={inputCls}
          value={alt}
          maxLength={ALT_MAX}
          placeholder="Ex.: Ginásio de reabilitação"
          onChange={(e) => {
            clear();
            setAlt(e.target.value);
          }}
        />
        <span className="text-[#5b6b7a]">
          Aparece por baixo da fotografia e ajuda quem não vê a imagem.
        </span>
      </div>
      <div className="flex flex-col gap-1 text-sm">
        <label htmlFor={`${uid}-p`} className="font-semibold">
          Onde aparece
        </label>
        <PlaceSelect
          id={`${uid}-p`}
          value={place}
          onChange={setPlace}
          disciplines={disciplines}
        />
      </div>
      <SaveMessage msg={msg} />
      <div>
        <button
          type="submit"
          disabled={pending || photo.busy || !photo.picked}
          className={btnPrimary}
        >
          Acrescentar fotografia
        </button>
      </div>
    </form>
  );
}

function PhotoItem({
  p,
  first,
  last,
  disciplines,
}: {
  p: PhotoRow;
  first: boolean;
  last: boolean;
  disciplines: Discipline[];
}) {
  const uid = useId();
  const [alt, setAlt] = useState(p.alt);
  const [place, setPlace] = useState(p.disciplineId ?? "");
  const { msg, pending, run, clear } = useSave();
  const [moving, startMove] = useTransition();
  const changed = alt !== p.alt || place !== (p.disciplineId ?? "");
  return (
    <li
      data-testid="photo-row"
      className="shadow-card flex flex-wrap gap-4 rounded-xl bg-white p-4"
    >
      {/* eslint-disable-next-line @next/next/no-img-element -- fotografia já reduzida */}
      <img
        src={staffPhotoUrl(p.id)}
        alt={p.alt}
        loading="lazy"
        className={`aspect-[4/3] w-40 rounded-xl bg-[#e9e5dc] object-cover ${p.isActive ? "" : "opacity-50"}`}
      />
      <div className="flex min-w-60 flex-1 flex-col gap-2 text-sm">
        {!p.isActive ? (
          <span className="w-fit rounded-full bg-[#f3f0ea] px-2 py-0.5 text-xs text-[#4a5b6b]">
            Escondida
          </span>
        ) : null}
        <label htmlFor={`${uid}-a`} className="font-semibold">
          O que mostra
        </label>
        <input
          id={`${uid}-a`}
          className={inputCls}
          value={alt}
          maxLength={ALT_MAX}
          onChange={(e) => {
            clear();
            setAlt(e.target.value);
          }}
        />
        <label htmlFor={`${uid}-p`} className="font-semibold">
          Onde aparece
        </label>
        <PlaceSelect
          id={`${uid}-p`}
          value={place}
          onChange={(v) => {
            clear();
            setPlace(v);
          }}
          disciplines={disciplines}
        />
        <SaveMessage msg={msg} />
        <div className="flex flex-wrap gap-1">
          <button
            type="button"
            disabled={pending || !changed}
            className={btnSecondary}
            onClick={() =>
              run(() =>
                updateSitePhoto({ id: p.id, alt, disciplineId: place || null }),
              )
            }
          >
            Guardar
          </button>
          <button
            type="button"
            disabled={pending}
            className={btnSecondary}
            onClick={() =>
              run(() => updateSitePhoto({ id: p.id, isActive: !p.isActive }))
            }
          >
            {p.isActive ? "Esconder do site" : "Mostrar no site"}
          </button>
          <button
            type="button"
            aria-label={`Subir «${p.alt}»`}
            disabled={moving || first}
            onClick={() =>
              startMove(async () => {
                await moveSitePhoto({ id: p.id, dir: -1 });
              })
            }
            className={`${btnSecondary} px-3 disabled:opacity-40`}
          >
            ↑
          </button>
          <button
            type="button"
            aria-label={`Descer «${p.alt}»`}
            disabled={moving || last}
            onClick={() =>
              startMove(async () => {
                await moveSitePhoto({ id: p.id, dir: 1 });
              })
            }
            className={`${btnSecondary} px-3 disabled:opacity-40`}
          >
            ↓
          </button>
        </div>
      </div>
    </li>
  );
}

/** Definições → Site: fotografias do espaço (página inicial ou de uma especialidade). */
export function SitePhotosEditor({
  rows,
  disciplines,
}: {
  rows: PhotoRow[];
  disciplines: Discipline[];
}) {
  const visible = rows.filter((r) => r.isActive).length;
  return (
    <div className="flex flex-col gap-3">
      {rows.length === 0 ? (
        <p className="text-muted text-sm">
          Ainda não há fotografias: o site mostra o logótipo e os números do
          espaço.
        </p>
      ) : (
        <p className="text-sm text-[#5b6b7a]">
          {visible} de {SPACE_PHOTOS_MAX} fotografias à vista. A primeira da
          página inicial aparece no topo do site.
        </p>
      )}
      <ul className="m-0 flex list-none flex-col gap-2 p-0">
        {rows.map((p, i) => (
          <PhotoItem
            key={p.id}
            p={p}
            first={i === 0}
            last={i === rows.length - 1}
            disciplines={disciplines}
          />
        ))}
      </ul>
      <AddPhotoForm disciplines={disciplines} />
    </div>
  );
}
