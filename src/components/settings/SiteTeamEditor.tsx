"use client";

import { useId, useState } from "react";
import {
  addSitePhoto,
  saveStaffSite,
  updateSitePhoto,
} from "@/app/(equipa)/definicoes/site/actions";
import { staffPhotoUrl, usePickedPhoto } from "./SitePhotosEditor";
import { btnSecondary, inputCls, SaveMessage, useSave } from "./useSave";

type Member = {
  id: string;
  name: string;
  show: boolean;
  title: string;
  /** Apresentação curta na página da especialidade. */
  bio: string;
  /** Pode marcar-se online com esta pessoa («Marcar com …»). */
  bookable: boolean;
  /** Fotografia à vista (se houver). */
  photoId: string | null;
};

/** Fotografia de uma pessoa: só com a autorização dela, que fica registada. */
function TeamPhoto({ m }: { m: Member }) {
  const uid = useId();
  const [open, setOpen] = useState(false);
  const [consent, setConsent] = useState(false);
  const photo = usePickedPhoto();
  const { msg, pending, run, clear } = useSave();
  return (
    <div className="flex flex-col gap-2 text-sm" data-testid="team-photo">
      <div className="flex flex-wrap items-center gap-3">
        {m.photoId ? (
          // eslint-disable-next-line @next/next/no-img-element -- fotografia já reduzida
          <img
            src={staffPhotoUrl(m.photoId)}
            alt={`Fotografia de ${m.name}`}
            className="size-16 rounded-full bg-[#e9e5dc] object-cover"
          />
        ) : (
          <span className="text-[#5b6b7a]">Sem fotografia no site.</span>
        )}
        {!open ? (
          <button
            type="button"
            className={btnSecondary}
            onClick={() => {
              clear();
              setOpen(true);
            }}
          >
            {m.photoId ? "Mudar fotografia" : "Acrescentar fotografia"}
          </button>
        ) : null}
        {m.photoId && !open ? (
          <button
            type="button"
            disabled={pending}
            className={btnSecondary}
            onClick={() =>
              run(() => updateSitePhoto({ id: m.photoId!, isActive: false }))
            }
          >
            Tirar a fotografia do site
          </button>
        ) : null}
      </div>
      {open ? (
        <form
          className="flex flex-col gap-2 rounded-xl bg-[#faf9f6] p-3"
          onSubmit={(e) => {
            e.preventDefault();
            if (!photo.picked) return;
            const fd = new FormData();
            fd.set("kind", "team");
            fd.set("staffId", m.id);
            fd.set("alt", `Fotografia de ${m.name}`);
            fd.set("consent", consent ? "1" : "");
            fd.set("file", photo.picked.blob, "foto.jpg");
            run(async () => {
              const r = await addSitePhoto(fd);
              if (r.ok) {
                setOpen(false);
                setConsent(false);
                photo.reset();
              }
              return r;
            });
          }}
        >
          <label htmlFor={`${uid}-f`} className="font-semibold">
            Fotografia de {m.name}
          </label>
          <input
            id={`${uid}-f`}
            type="file"
            accept="image/jpeg,image/png,image/webp,image/heic"
            onChange={(e) => {
              clear();
              void photo.pick(e.target.files?.[0]);
            }}
          />
          {photo.busy ? <p>A preparar a fotografia…</p> : null}
          {photo.error ? (
            <p role="alert" className="text-[#8a1c1c]">
              {photo.error}
            </p>
          ) : null}
          {photo.picked ? (
            // eslint-disable-next-line @next/next/no-img-element -- pré-visualização local (blob:)
            <img
              src={photo.picked.url}
              alt="Pré-visualização"
              className="size-24 rounded-full object-cover"
            />
          ) : null}
          <label className="flex items-start gap-2">
            <input
              type="checkbox"
              className="mt-0.5 size-5"
              checked={consent}
              onChange={(e) => setConsent(e.target.checked)}
            />
            <span>
              {m.name} autorizou que esta fotografia apareça no site (fica
              registado quem confirmou e quando).
            </span>
          </label>
          <div className="flex gap-2">
            <button
              type="submit"
              disabled={pending || photo.busy || !photo.picked || !consent}
              className={btnSecondary}
            >
              Guardar fotografia
            </button>
            <button
              type="button"
              className={btnSecondary}
              onClick={() => {
                setOpen(false);
                photo.reset();
              }}
            >
              Cancelar
            </button>
          </div>
        </form>
      ) : null}
      <SaveMessage msg={msg} />
    </div>
  );
}

function Row({ m }: { m: Member }) {
  const [show, setShow] = useState(m.show);
  const [title, setTitle] = useState(m.title);
  const [bio, setBio] = useState(m.bio);
  const bioId = useId();
  const { msg, pending, run, clear } = useSave();
  const changed = show !== m.show || title !== m.title || bio !== m.bio;
  return (
    <li className="flex flex-col gap-2 rounded-xl border border-[#ece9e2] p-4">
      <div className="flex flex-wrap items-center gap-3">
        <label className="flex min-w-48 flex-1 items-center gap-2 font-semibold">
          <input
            type="checkbox"
            className="size-5"
            checked={show}
            onChange={(e) => {
              clear();
              setShow(e.target.checked);
            }}
          />
          {m.name}
        </label>
        <input
          aria-label={`Função de ${m.name} no site`}
          placeholder="Função (ex.: Fisioterapeuta)"
          maxLength={80}
          className={`${inputCls} min-w-0 flex-1`}
          value={title}
          onChange={(e) => {
            clear();
            setTitle(e.target.value);
          }}
        />
        <button
          type="button"
          disabled={pending || !changed}
          className={btnSecondary}
          onClick={() =>
            run(() => saveStaffSite({ staffId: m.id, show, title, bio }))
          }
        >
          Guardar
        </button>
      </div>
      <label htmlFor={bioId} className="text-sm font-semibold">
        Apresentação na página da especialidade
      </label>
      <textarea
        id={bioId}
        rows={3}
        maxLength={800}
        placeholder="Ex.: Licenciada em Fisioterapia (2015). Formação em terapia manual."
        className={inputCls}
        value={bio}
        onChange={(e) => {
          clear();
          setBio(e.target.value);
        }}
      />
      <p className="text-muted m-0 text-xs">
        Só factos: formação, experiência, áreas em que trabalha.{" "}
        {m.bookable
          ? "No site aparece «Marcar com …», que abre a marcação online já com esta pessoa."
          : "Não aparece «Marcar com …» porque não tem marcações online (Definições → Equipa)."}
      </p>
      <SaveMessage msg={msg} />
      <TeamPhoto m={m} />
    </li>
  );
}

export function SiteTeamEditor({ staff }: { staff: Member[] }) {
  if (!staff.length)
    return <p className="text-muted text-sm">Sem equipa ativa.</p>;
  return (
    <ul className="flex flex-col gap-3" aria-label="Equipa no site">
      {staff.map((m) => (
        <Row key={m.id} m={m} />
      ))}
    </ul>
  );
}
