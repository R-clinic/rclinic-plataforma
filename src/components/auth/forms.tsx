"use client";

import { useActionState, useEffect, useRef, useState } from "react";
import { useFormStatus } from "react-dom";
import Link from "next/link";
import {
  confirmEnrollmentAction,
  requestResetAction,
  setPasswordAction,
  signInAction,
  startEnrollmentAction,
  verifyCodeAction,
  type EnrollState,
  type FormState,
} from "@/app/entrar/actions";

const input =
  "h-[52px] w-full rounded-[14px] border-0 bg-[#f6f5f1] px-4 text-base shadow-[inset_0_0_0_1px_#e6e2d9] outline-none focus:bg-white focus:shadow-[inset_0_0_0_2px_#083050,0_0_0_4px_rgba(8,48,80,0.08)]";
const label = "flex flex-col gap-2 text-[13px] font-bold text-[#33475a]";

function Submit({ children }: { children: React.ReactNode }) {
  const { pending } = useFormStatus();
  return (
    <button
      type="submit"
      disabled={pending}
      className="bg-brand text-brand-contrast h-[54px] w-full rounded-[14px] font-bold shadow-[0_10px_24px_rgba(8,48,80,0.24),inset_0_1px_0_rgba(255,255,255,0.12)] disabled:opacity-60"
    >
      {pending ? "A verificar…" : children}
    </button>
  );
}

function Feedback({ state }: { state: FormState }) {
  if (state.error) {
    return (
      <div
        role="alert"
        data-testid="form-error"
        className="rounded-xl bg-[#fdecec] p-3 text-sm text-[#8a1c1c]"
      >
        <p>{state.error}</p>
        {state.problems?.length ? (
          <ul className="mt-1 list-disc pl-5">
            {state.problems.map((p) => (
              <li key={p}>{p}</li>
            ))}
          </ul>
        ) : null}
      </div>
    );
  }
  if (state.message) {
    return (
      <p
        role="status"
        className="rounded-xl bg-[#e6f2ec] p-3 text-sm text-[#1f5139]"
      >
        {state.message}
      </p>
    );
  }
  return null;
}

function CodeInput() {
  return (
    <label className={label}>
      Código de 6 algarismos
      <input
        name="code"
        inputMode="numeric"
        autoComplete="one-time-code"
        pattern="[0-9 ]{6,7}"
        maxLength={7}
        required
        autoFocus
        className={`${input} text-center text-2xl tracking-[0.4em]`}
      />
    </label>
  );
}

export function SignInForm({
  next,
  initialError,
}: {
  next: string;
  initialError?: string;
}) {
  const [state, action] = useActionState(signInAction, { error: initialError });
  return (
    <form action={action} className="flex flex-col gap-4">
      <input type="hidden" name="next" value={next} />
      <label className={label}>
        Email
        <input
          name="email"
          type="email"
          autoComplete="username"
          required
          className={input}
        />
      </label>
      <label className={label}>
        Palavra-passe
        <input
          name="password"
          type="password"
          autoComplete="current-password"
          required
          className={input}
        />
      </label>
      <Feedback state={state} />
      <Submit>Entrar</Submit>
      <Link
        href="/entrar/recuperar"
        className="text-center text-sm font-medium"
      >
        Esqueci-me da palavra-passe
      </Link>
    </form>
  );
}

export function VerifyCodeForm({ next }: { next: string }) {
  const [state, action] = useActionState(verifyCodeAction, {});
  return (
    <form action={action} className="flex flex-col gap-4">
      <input type="hidden" name="next" value={next} />
      <p className="text-muted text-sm">
        Abre a app de autenticação no telemóvel e escreve o código que aparece
        para a Rclinic.
      </p>
      <CodeInput />
      <Feedback state={state} />
      <Submit>Confirmar</Submit>
    </form>
  );
}

export function EnrollForm({ next }: { next: string }) {
  const [enroll, setEnroll] = useState<EnrollState | null>(null);
  const started = useRef(false);
  const [state, action] = useActionState(confirmEnrollmentAction, {});

  useEffect(() => {
    if (started.current) return;
    started.current = true;
    startEnrollmentAction().then((r) => {
      if (r.status === "already_done") window.location.assign(next);
      else setEnroll(r);
    });
  }, [next]);

  if (!enroll) return <p className="text-muted">A preparar o código QR…</p>;
  if (enroll.status === "error")
    return <Feedback state={{ error: enroll.error }} />;
  if (enroll.status !== "ready") return null;

  return (
    <form action={action} className="flex flex-col gap-4">
      <input type="hidden" name="next" value={next} />
      <input type="hidden" name="factorId" value={enroll.factorId} />
      <ol className="flex list-decimal flex-col gap-2 pl-5 text-sm">
        <li>
          Instala no telemóvel uma app de autenticação (por exemplo Google
          Authenticator ou Microsoft Authenticator).
        </li>
        <li>Na app, escolhe “adicionar conta” e lê este código QR:</li>
      </ol>
      {/* eslint-disable-next-line @next/next/no-img-element -- QR gerado pelo Supabase (data URI) */}
      <img
        src={enroll.qrCode}
        alt="Código QR para a app de autenticação"
        width={200}
        height={200}
        className="mx-auto rounded-lg border border-[#ece9e2] bg-white p-2"
      />
      <details className="text-sm">
        <summary className="cursor-pointer font-medium">
          Não consigo ler o código QR
        </summary>
        <p className="text-muted mt-2">Escreve esta chave na app:</p>
        <code
          data-testid="totp-secret"
          className="mt-1 block rounded-lg bg-[#f1f3f6] p-2 font-mono break-all"
        >
          {enroll.secret}
        </code>
      </details>
      <p className="text-sm">
        3. Escreve o código de 6 algarismos que a app mostra:
      </p>
      <CodeInput />
      <Feedback state={state} />
      <Submit>Ativar e entrar</Submit>
    </form>
  );
}

export function ResetRequestForm({
  backHref = "/entrar",
}: {
  backHref?: string;
}) {
  const [state, action] = useActionState(requestResetAction, {});
  return (
    <form action={action} className="flex flex-col gap-4">
      <label className={label}>
        Email
        <input
          name="email"
          type="email"
          autoComplete="username"
          required
          className={input}
        />
      </label>
      <Feedback state={state} />
      <Submit>Enviar link</Submit>
      <Link href={backHref} className="text-center text-sm font-medium">
        Voltar a entrar
      </Link>
    </form>
  );
}

export function SetPasswordForm() {
  const [state, action] = useActionState(setPasswordAction, {});
  return (
    <form action={action} className="flex flex-col gap-4">
      <p className="text-muted text-sm">
        Pelo menos 12 caracteres, com letras maiúsculas, minúsculas e
        algarismos. Uma frase curta que só tu saibas é uma boa opção.
      </p>
      <label className={label}>
        Nova palavra-passe
        <input
          name="password"
          type="password"
          autoComplete="new-password"
          required
          minLength={12}
          className={input}
        />
      </label>
      <label className={label}>
        Repetir a palavra-passe
        <input
          name="confirm"
          type="password"
          autoComplete="new-password"
          required
          className={input}
        />
      </label>
      <Feedback state={state} />
      <Submit>Guardar palavra-passe</Submit>
    </form>
  );
}
