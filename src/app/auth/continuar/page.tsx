import type { Metadata } from "next";
import { AuthShell } from "@/components/auth/AuthShell";
import { ContinueFromLink } from "./ContinueFromLink";

export const metadata: Metadata = { title: "A abrir o link" };

export default function ContinuePage() {
  return (
    <AuthShell title="A abrir o link…" subtitle="Só um momento.">
      <ContinueFromLink />
    </AuthShell>
  );
}
