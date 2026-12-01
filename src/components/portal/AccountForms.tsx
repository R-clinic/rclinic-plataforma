"use client";

import Link from "next/link";
import { useActionState, useId, useState } from "react";
import { useFormStatus } from "react-dom";
import {
  clientSendCodeAction,
  clientSignInAction,
  clientVerifyCodeAction,
  type CodeState,
  clientSignUpAction,
  completeProfileAction,
  type SignUpState,
  type SimpleState,
} from "@/app/cliente/actions";

const input =
  "h-[52px] w-full rounded-[14px] border-0 bg-[#f6f5f1] px-4 text-base shadow-[inset_0_0_0_1px_#e6e2d9] outline-none focus:bg-white focus:shadow-[inset_0_0_0_2px_#083050,0_0_0_4px_rgba(8,48,80,0.08)] aria-[invalid=true]:border-[#9b1c1c]";

function Submit({
  children,
  busy,
}: {
  children: React.ReactNode;
  busy: string;
}) {
  const { pending } = useFormStatus();
  return (
    <button
      type="submit"
      disabled={pending}
      className="bg-brand text-brand-contrast h-[54px] w-full rounded-[14px] font-bold shadow-[0_10px_24px_rgba(8,48,80,0.24),inset_0_1px_0_rgba(255,255,255,0.12)] disabled:opacity-60"
    >
      {pending ? busy : children}
    </button>
  );
}

function Alert({ text }: { text?: string }) {
  if (!text) return null;
  return (
    <p
      role="alert"
      data-testid="form-error"
      className="rounded-xl bg-[#fdecec] p-3 text-sm text-[#8a1c1c]"
    >
      {text}
    </p>
  );
}

function Field({
  id,
  label,
  error,
  hint,
  ...rest
}: {
  id: string;
  label: string;
  error?: string;
  hint?: string;
} & React.InputHTMLAttributes<HTMLInputElement>) {
  return (
    <div className="flex flex-col gap-1 text-sm">
      <label htmlFor={id} className="font-medium">
        {label}
      </label>
      <input
        id={id}
        className={input}
        aria-invalid={error ? true : undefined}
        aria-describedby={error || hint ? `${id}-d` : undefined}
        {...rest}
      />
      {error || hint ? (
        <span
          id={`${id}-d`}
          className={error ? "text-[#8a1c1c]" : "text-muted"}
        >
          {error ?? hint}
        </span>
      ) : null}
    </div>
  );
}

export function SignUpForm() {
  const uid = useId();
  const [state, action] = useActionState<SignUpState, FormData>(
    clientSignUpAction,
    {},
  );
  const e = state.errors ?? {};
  const v = state.values;

  if (state.sentTo) {
    return (
      <div role="status" className="flex flex-col gap-3">
        <p className="rounded-xl bg-[#e6f2ec] p-3 text-[#1f5139]">
          Enviámos um email para <strong>{state.sentTo}</strong>. Abre-o e
          carrega no link para confirmar a conta.
        </p>
        <p className="text-muted text-sm">
          Não chegou? Vê na pasta de spam. O link é válido durante 24 horas.
        </p>
      </div>
    );
  }

  return (
    <form action={action} noValidate className="flex flex-col gap-4">
      <Field
        id={`${uid}n`}
        name="fullName"
        defaultValue={v?.fullName}
        label="Nome completo"
        autoComplete="name"
        error={e.fullName}
      />
      <Field
        id={`${uid}e`}
        name="email"
        defaultValue={v?.email}
        type="email"
        label="Email"
        autoComplete="email"
        error={e.email}
      />
      <Field
        id={`${uid}t`}
        name="phone"
        defaultValue={v?.phone}
        type="tel"
        inputMode="tel"
        label="Telemóvel"
        autoComplete="tel"
        error={e.phone}
      />
      <Field
        id={`${uid}b`}
        name="birthDate"
        defaultValue={v?.birthDate}
        type="date"
        label="Data de nascimento"
        autoComplete="bday"
        error={e.birthDate}
        hint="É preciso ter pelo menos 16 anos."
      />
      <Field
        id={`${uid}p`}
        name="password"
        type="password"
        label="Palavra-passe"
        autoComplete="new-password"
        error={e.password}
        hint="Pelo menos 12 caracteres, com maiúsculas, minúsculas e algarismos."
      />
      {e.passwordProblems?.length ? (
        <ul className="-mt-2 list-disc pl-5 text-sm text-[#8a1c1c]">
          {e.passwordProblems.map((p) => (
            <li key={p}>{p}</li>
          ))}
        </ul>
      ) : null}
      <Field
        id={`${uid}c`}
        name="confirm"
        type="password"
        label="Repetir a palavra-passe"
        autoComplete="new-password"
        error={e.confirm}
      />
      <label className="flex items-start gap-2 text-sm">
        <input
          type="checkbox"
          name="privacy"
          defaultChecked={v?.privacy}
          className="mt-1 size-4"
          aria-invalid={e.privacy ? true : undefined}
        />
        <span>
          Li a{" "}
          <Link
            href="/privacidade"
            target="_blank"
            className="font-semibold underline"
          >
            informação sobre os meus dados
          </Link>
          .
        </span>
      </label>
      {e.privacy ? (
        <span className="-mt-2 text-sm text-[#8a1c1c]">{e.privacy}</span>
      ) : null}
      <Alert text={state.error} />
      <Submit busy="A criar…">Criar conta</Submit>
      <p className="text-center text-sm">
        Já tens conta?{" "}
        <Link href="/cliente/entrar" className="font-semibold underline">
          Entrar
        </Link>
      </p>
    </form>
  );
}

export function ClientSignInForm({ initialError }: { initialError?: string }) {
  const uid = useId();
  const [state, action] = useActionState<SimpleState, FormData>(
    clientSignInAction,
    {
      error: initialError,
    },
  );
  return (
    <form action={action} className="flex flex-col gap-4">
      <Field
        id={`${uid}e`}
        name="email"
        type="email"
        label="Email"
        autoComplete="username"
        required
      />
      <Field
        id={`${uid}p`}
        name="password"
        type="password"
        label="Palavra-passe"
        autoComplete="current-password"
        required
      />
      <Alert text={state.error} />
      <Submit busy="A entrar…">Entrar</Submit>
      <Link
        href="/cliente/recuperar"
        className="text-center text-sm font-medium"
      >
        Esqueci-me da palavra-passe
      </Link>
      <p className="text-center text-sm">
        Ainda não tens conta?{" "}
        <Link href="/cliente/criar-conta" className="font-semibold underline">
          Criar conta
        </Link>
      </p>
    </form>
  );
}

export function CompleteProfileForm({
  initial,
}: {
  initial: { fullName?: string; phone?: string; birthDate?: string };
}) {
  const uid = useId();
  const [state, action] = useActionState<SimpleState, FormData>(
    completeProfileAction,
    {},
  );
  return (
    <form action={action} className="flex flex-col gap-4">
      <Field
        id={`${uid}n`}
        name="fullName"
        label="Nome completo"
        defaultValue={initial.fullName}
        autoComplete="name"
      />
      <Field
        id={`${uid}t`}
        name="phone"
        type="tel"
        label="Telemóvel"
        defaultValue={initial.phone}
        autoComplete="tel"
      />
      <Field
        id={`${uid}b`}
        name="birthDate"
        type="date"
        label="Data de nascimento"
        defaultValue={initial.birthDate}
        autoComplete="bday"
      />
      <Alert text={state.error} />
      <Submit busy="A guardar…">Continuar</Submit>
    </form>
  );
}

/**
 * Entrar com um código enviado por email (passo 1: email; passo 2: código).
 * Quem preferir, entra com palavra-passe.
 */
export function ClientCodeSignIn({ initialError }: { initialError?: string }) {
  const uid = useId();
  const [usePassword, setUsePassword] = useState(false);
  const [sent, sendAction] = useActionState<CodeState, FormData>(
    clientSendCodeAction,
    {
      step: "email",
      error: initialError,
    },
  );
  const [checked, verifyAction] = useActionState<CodeState, FormData>(
    clientVerifyCodeAction,
    {
      step: "code",
    },
  );
  // Recomeçar (outro email) volta ao passo 1.
  const [restart, setRestart] = useState(0);
  const onCodeStep =
    sent.step === "code" && checked.step !== "email" && restart === 0;
  const email = sent.email ?? "";

  if (usePassword) {
    return (
      <div className="flex flex-col gap-4">
        <ClientSignInForm />
        <button
          type="button"
          className="text-sm font-semibold underline"
          onClick={() => setUsePassword(false)}
        >
          Entrar com código por email
        </button>
      </div>
    );
  }

  if (onCodeStep) {
    return (
      <form action={verifyAction} className="flex flex-col gap-4">
        <p
          role="status"
          className="rounded-xl bg-[#e6f2ec] p-3 text-sm text-[#1f5139]"
        >
          Se o email estiver certo, enviámos um código para{" "}
          <strong>{email}</strong>. Pode demorar um minuto; vê também o spam.
          Também podes carregar no link do email.
        </p>
        <input type="hidden" name="email" value={email} />
        <Field
          id={`${uid}c`}
          name="code"
          label="Código"
          inputMode="numeric"
          autoComplete="one-time-code"
          pattern="[0-9 ]*"
          maxLength={10}
          required
        />
        <Alert text={checked.error} />
        <Submit busy="A entrar…">Entrar</Submit>
        <button
          type="button"
          className="text-sm font-semibold underline"
          onClick={() => setRestart((n) => n + 1)}
        >
          Usar outro email ou pedir novo código
        </button>
      </form>
    );
  }

  return (
    <div className="flex flex-col gap-4">
      <form
        action={(fd) => {
          setRestart(0);
          return sendAction(fd);
        }}
        className="flex flex-col gap-4"
      >
        <Field
          id={`${uid}e`}
          name="email"
          type="email"
          label="Email"
          autoComplete="email"
          defaultValue={email}
          required
          hint="Enviamos um código para entrares. Na primeira vez, a conta fica criada."
        />
        <Alert
          text={
            sent.step === "email"
              ? sent.error
              : checked.step === "email"
                ? checked.error
                : undefined
          }
        />
        <Submit busy="A enviar…">Receber código</Submit>
      </form>
      <button
        type="button"
        className="text-sm font-semibold underline"
        onClick={() => setUsePassword(true)}
      >
        Prefiro entrar com palavra-passe
      </button>
    </div>
  );
}
