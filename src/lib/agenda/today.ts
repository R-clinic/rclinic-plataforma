/**
 * Ecrã «Hoje» da receção (melhoria n.º 4): junta as marcações do dia com o que a
 * receção precisa de saber de cada cliente (dívida, questionário por preencher,
 * pack a acabar, faltas) e conta cada coisa para os totais do topo.
 * Só lógica pura: as leituras estão em `today-data.ts`.
 */
import type { AppointmentStatus } from "./types";
import { isStandby, statusLabel } from "./standby";

export type TodayAppointment = {
  id: string;
  startsAt: string;
  endsAt: string;
  status: AppointmentStatus;
  clientId: string | null;
  clientName: string;
  staffName: string;
  staffColor: string;
  serviceName: string;
  confirmedByClient: boolean;
  /** Em stand-by desde (hora guardada até o cliente confirmar). */
  standbyAt?: string | null;
};

export type TodayFacts = {
  debts: Map<string, number>;
  questionnairePending: Set<string>;
  packAlerts: Map<string, string[]>;
  attendance: Map<string, string>;
};

export type TodayRow = TodayAppointment & {
  statusLabel: string;
  standby: boolean;
  debtCents: number;
  questionnairePending: boolean;
  packAlerts: string[];
  attendance: string;
  done: boolean;
};

export type TodaySummary = {
  appointments: number;
  toArrive: number;
  confirmed: number;
  withDebt: number;
  questionnaires: number;
  packs: number;
};

const CANCELLED: AppointmentStatus[] = ["cancelled_on_time", "cancelled_late"];
const DONE: AppointmentStatus[] = ["arrived", "completed", "no_show"];

/** Marcações do dia (sem as canceladas), por hora, com os avisos de cada cliente. */
export function buildToday(
  appts: TodayAppointment[],
  facts: TodayFacts,
): { rows: TodayRow[]; summary: TodaySummary } {
  const rows = appts
    .filter((a) => !CANCELLED.includes(a.status))
    .sort((a, b) =>
      a.startsAt === b.startsAt
        ? a.clientName.localeCompare(b.clientName, "pt")
        : a.startsAt < b.startsAt
          ? -1
          : 1,
    )
    .map((a): TodayRow => {
      const c = a.clientId ?? "";
      return {
        ...a,
        statusLabel: statusLabel({
          status: a.status,
          standbyAt: a.standbyAt ?? null,
        }),
        standby: isStandby({
          status: a.status,
          standbyAt: a.standbyAt ?? null,
        }),
        debtCents: facts.debts.get(c) ?? 0,
        questionnairePending: facts.questionnairePending.has(a.id),
        packAlerts: facts.packAlerts.get(c) ?? [],
        attendance: facts.attendance.get(c) ?? "",
        done: DONE.includes(a.status),
      };
    });

  // Cada cliente conta uma vez na dívida e nos packs, mesmo com várias marcações.
  const clients = (pred: (r: TodayRow) => boolean) =>
    new Set(rows.filter(pred).map((r) => r.clientId ?? r.id)).size;

  return {
    rows,
    summary: {
      appointments: rows.length,
      toArrive: rows.filter((r) => !r.done).length,
      confirmed: rows.filter((r) => !r.done && r.confirmedByClient).length,
      withDebt: clients((r) => r.debtCents > 0),
      questionnaires: rows.filter((r) => r.questionnairePending && !r.done)
        .length,
      packs: clients((r) => r.packAlerts.length > 0),
    },
  };
}

/** «Faz 40 anos» (ou só «Faz anos» sem idade). */
export function birthdayText(age: number | null): string {
  return age && age > 0 ? `Faz ${age} anos` : "Faz anos";
}
