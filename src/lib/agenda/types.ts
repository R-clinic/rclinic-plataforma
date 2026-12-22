import type { Database } from "@/lib/supabase/database.types";
import type { BlockKind } from "./blocks";
import type { AgendaView } from "./range";

export type AppointmentStatus =
  Database["public"]["Enums"]["appointment_status"];

export const STATUS_LABELS: Record<AppointmentStatus, string> = {
  pending: "Por confirmar",
  confirmed: "Confirmada",
  arrived: "Chegou",
  completed: "Concluída",
  no_show: "Faltou",
  cancelled_on_time: "Cancelada",
  cancelled_late: "Cancelada tarde",
};

export type AgendaStaff = {
  id: string;
  name: string;
  color: string;
  tint: string;
  specs: string[];
};

export type AgendaResource = {
  id: string;
  name: string;
  capacity: number;
  autoAssign: boolean;
  sort: number;
};

export type AgendaService = {
  id: string;
  name: string;
  durationMin: number;
  priceCents: number;
  specLabel: string;
  disciplineId: string | null;
};

/** O que o formulário de marcação precisa de saber sobre o catálogo. */
export type AgendaCatalog = {
  services: AgendaService[];
  /** profissional → serviços que faz */
  staffServices: Record<string, string[]>;
  /** serviço → salas onde pode ser feito (vazio = não precisa de sala) */
  serviceRooms: Record<string, string[]>;
  /** profissional → salas preferidas, por ordem */
  roomPrefs: Record<string, string[]>;
  /** profissional → horário (1 = segunda; minutos desde a meia-noite) */
  workingHours: Record<string, WorkingInterval[]>;
  /** Descontos ativos (a validade por dia/especialidade vê-se no formulário). */
  discounts: import("@/lib/settings/discounts").Discount[];
};

export type WorkingInterval = {
  weekday: number;
  startMin: number;
  endMin: number;
};

export type AgendaAppointment = {
  id: string;
  dateKey: string;
  startMin: number;
  endMin: number;
  startsAt: string;
  endsAt: string;
  status: AppointmentStatus;
  staffId: string;
  resourceId: string | null;
  clientId: string;
  clientName: string;
  clientPhone: string | null;
  /** Só para quem tem `clients.contacts`. */
  clientEmail: string | null;
  /** Estado do lembrete (SMS/email) desta marcação; vazio = ainda não há. */
  reminders: AppointmentReminder[];
  /** Quando o cliente confirmou pelo link do lembrete (null = ainda não). */
  clientConfirmedAt: string | null;
  /** Em stand-by desde (hora guardada até o cliente confirmar; null = não está). */
  standbyAt: string | null;
  agendaNote: string | null;
  /** «Faltou 2 vezes nos últimos 6 meses»; vazio = sem faltas. */
  attendance: string;
  /** 2 ou mais faltas no período: aviso a vermelho. */
  attendanceSerious: boolean;
  /** Packs do cliente a acabar ou a expirar («Pack 10: restam 2 sessões por marcar»). */
  packAlerts: string[];
  /** «Tem seguro: Médis» (seguros em vigor no dia da marcação); vazio = nenhum. */
  insurance: string;
  serviceId: string;
  serviceName: string;
  specLabel: string;
  internalNote: string | null;
  allowOverlap: boolean;
  /** Marcações criadas juntas com "Repetir". */
  seriesId: string | null;
  priceCents: number | null;
  discountCents: number;
  discountId: string | null;
  source: Database["public"]["Enums"]["appointment_source"];
  createdAt: string;
  updatedAt: string;
};

export type AppointmentReminder = {
  channel: Database["public"]["Enums"]["message_channel"];
  status: Database["public"]["Enums"]["message_status"];
  sentAt: string | null;
};

export type AgendaBlock = {
  id: string;
  staffId: string | null;
  resourceId: string | null;
  dateKey: string;
  startMin: number;
  endMin: number;
  reason: string;
  /**
   * "pilates" = aula de Pilates do profissional (bloco cinzento, sem alunos);
   * "timeblock" = tempo bloqueado (reunião, tempo pessoal…), que se pode mudar/apagar.
   */
  kind?: "absence" | "pilates" | "timeblock";
  /** Só em "timeblock". */
  blockKind?: BlockKind;
  /** Nota privada (só o próprio e o administrador; senão null). */
  note?: string | null;
  seriesId?: string | null;
  /** Horas verdadeiras (sem cortar às horas visíveis), para editar. */
  realStartMin?: number;
  realEndMin?: number;
};

export type AgendaData = {
  view: AgendaView;
  dateKey: string;
  todayKey: string;
  days: string[];
  staff: AgendaStaff[];
  resources: AgendaResource[];
  appointments: AgendaAppointment[];
  blocks: AgendaBlock[];
  closures: { day: string; reason: string }[];
  permissions: string[];
  myStaffId: string;
  catalog: AgendaCatalog;
  /** Horas visíveis na grelha (minutos desde a meia-noite, Lisboa). */
  hours: { startMin: number; endMin: number };
  /** Lista de espera em aberto (vazia para quem não pode marcar). */
  waitlist: {
    entries: import("./waitlist").WaitlistEntry[];
    deadlines: import("./waitlist").WaitlistDeadlines;
  };
};

/** Horas visíveis por omissão na grelha (Lisboa). */
export const DAY_START_MIN = 7 * 60;
export const DAY_END_MIN = 21 * 60;
