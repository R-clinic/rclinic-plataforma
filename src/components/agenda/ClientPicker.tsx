"use client";

import { formatPhone } from "@/lib/phone";
import { useEffect, useState, useTransition } from "react";
import {
  createQuickClient,
  searchClients,
  type ClientHit,
} from "@/app/(equipa)/agenda/actions";

const input =
  "h-11 w-full rounded-xl border-0 bg-[#f6f5f1] shadow-[inset_0_0_0_1px_#e6e2d9] px-3 outline-none focus:border-[#083050] focus:ring-4 focus:ring-[#083050]/20";

/** Procurar um cliente pelo nome, telemóvel ou email — ou criar um novo. */
export function ClientPicker({
  value,
  onChange,
  canCreate,
}: {
  value: ClientHit | null;
  onChange: (c: ClientHit | null) => void;
  canCreate: boolean;
}) {
  const [query, setQuery] = useState("");
  const [hits, setHits] = useState<ClientHit[]>([]);
  const [creating, setCreating] = useState(false);
  const [form, setForm] = useState({ fullName: "", phone: "", email: "" });
  const [error, setError] = useState<string | null>(null);
  const [dups, setDups] = useState<ClientHit[]>([]);
  const [pending, startTransition] = useTransition();

  useEffect(() => {
    if (value || query.trim().length < 2) return;
    const t = setTimeout(() => {
      searchClients(query).then(setHits);
    }, 250);
    return () => clearTimeout(t);
  }, [query, value]);

  if (value) {
    return (
      <div className="flex items-center justify-between gap-3 rounded-xl border border-[#ece9e2] px-3 py-2.5">
        <span className="min-w-0">
          <span className="block font-semibold" data-testid="picked-client">
            {value.name}
          </span>
          <span className="text-muted block text-xs">
            {[formatPhone(value.phone), value.email]
              .filter(Boolean)
              .join(" · ") || "sem contactos"}
          </span>
        </span>
        <button
          type="button"
          onClick={() => {
            onChange(null);
            setQuery("");
            setHits([]);
          }}
          className="h-9 rounded-lg border border-[#d5dbe2] px-3 text-sm font-semibold"
        >
          Trocar
        </button>
      </div>
    );
  }

  function create(ignoreDuplicates = false) {
    setError(null);
    startTransition(async () => {
      const r = await createQuickClient({ ...form, ignoreDuplicates });
      if (r.ok) {
        onChange(r.client);
        setCreating(false);
        setDups([]);
      } else {
        setError(r.message);
        setDups(r.duplicates ?? []);
      }
    });
  }

  if (creating) {
    return (
      <div className="flex flex-col gap-2 rounded-xl border border-[#ece9e2] p-3">
        <span className="text-sm font-semibold">Novo cliente</span>
        <label className="flex flex-col gap-1 text-sm">
          Nome completo
          <input
            className={input}
            value={form.fullName}
            onChange={(e) => setForm({ ...form, fullName: e.target.value })}
            autoFocus
          />
        </label>
        <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
          <label className="flex flex-col gap-1 text-sm">
            Telemóvel
            <input
              className={input}
              inputMode="tel"
              value={form.phone}
              onChange={(e) => setForm({ ...form, phone: e.target.value })}
            />
          </label>
          <label className="flex flex-col gap-1 text-sm">
            Email (opcional)
            <input
              className={input}
              type="email"
              value={form.email}
              onChange={(e) => setForm({ ...form, email: e.target.value })}
            />
          </label>
        </div>
        {error ? (
          <div
            role="alert"
            className="rounded-lg bg-[#fdecec] p-2 text-sm text-[#8a1c1c]"
          >
            {error}
            {dups.length ? (
              <ul className="mt-2 flex flex-col gap-1">
                {dups.map((d) => (
                  <li
                    key={d.id}
                    className="flex items-center justify-between gap-2"
                  >
                    <span>
                      {d.name}{" "}
                      <span className="text-muted">
                        {[formatPhone(d.phone), d.email]
                          .filter(Boolean)
                          .join(" · ")}
                      </span>
                    </span>
                    <button
                      type="button"
                      onClick={() => onChange(d)}
                      className="h-8 rounded-lg bg-[#083050] px-3 text-xs font-semibold text-white"
                    >
                      Usar este
                    </button>
                  </li>
                ))}
              </ul>
            ) : null}
          </div>
        ) : null}
        <div className="flex flex-wrap gap-2">
          <button
            type="button"
            disabled={pending}
            onClick={() => create(false)}
            className="h-10 rounded-xl bg-[#083050] px-4 font-semibold text-white disabled:opacity-60"
          >
            Criar cliente
          </button>
          {dups.length ? (
            <button
              type="button"
              disabled={pending}
              onClick={() => create(true)}
              className="h-10 rounded-xl border border-[#d5dbe2] px-4 font-semibold"
            >
              É outra pessoa — criar na mesma
            </button>
          ) : null}
          <button
            type="button"
            onClick={() => setCreating(false)}
            className="h-10 rounded-xl px-3 font-semibold text-[#4a5b6b]"
          >
            Voltar à pesquisa
          </button>
        </div>
      </div>
    );
  }

  return (
    <div className="flex flex-col gap-2">
      <input
        className={input}
        placeholder="Procurar por nome, telemóvel ou email"
        aria-label="Procurar cliente"
        value={query}
        onChange={(e) => setQuery(e.target.value)}
      />
      {query.trim().length >= 2 ? (
        <ul
          className="flex flex-col rounded-xl border border-[#ece9e2]"
          aria-label="Resultados"
        >
          {hits.map((h) => (
            <li key={h.id}>
              <button
                type="button"
                onClick={() => onChange(h)}
                className="flex min-h-11 w-full flex-col items-start px-3 py-2 text-left hover:bg-[#f6f5f1]"
              >
                <span className="font-semibold">{h.name}</span>
                <span className="text-muted text-xs">
                  {[formatPhone(h.phone), h.email]
                    .filter(Boolean)
                    .join(" · ") || "sem contactos"}
                </span>
              </button>
            </li>
          ))}
          {hits.length === 0 ? (
            <li className="text-muted px-3 py-2 text-sm">
              Nenhum cliente encontrado.
            </li>
          ) : null}
        </ul>
      ) : null}
      {canCreate ? (
        <button
          type="button"
          onClick={() => {
            // Aproveitar o que já foi escrito na pesquisa: telemóvel, email ou nome.
            const q = query.trim();
            const isPhone = /^[\d\s+().-]+$/.test(q);
            const isEmail = q.includes("@");
            setCreating(true);
            setForm({
              fullName: isPhone || isEmail ? "" : q,
              phone: isPhone ? q : "",
              email: isEmail ? q : "",
            });
          }}
          className="self-start text-sm font-semibold text-[#083050] underline"
        >
          + Novo cliente
        </button>
      ) : null}
    </div>
  );
}
