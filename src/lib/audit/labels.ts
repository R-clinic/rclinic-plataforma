/**
 * Registo de auditoria: nomes em português, filtros do endereço e CSV.
 * O registo guarda só quem, quando, o quê (tabela + id) e os NOMES das colunas que mudaram,
 * nunca valores.
 */
import { addDays, isDateKey } from "@/lib/time/lisbon";

export type AuditRow = {
  id: number;
  occurred_at: string;
  actor_kind: "staff" | "client" | "removed" | "system";
  actor_staff_id: string | null;
  actor_name: string | null;
  action: "INSERT" | "UPDATE" | "DELETE" | "VIEW";
  table_schema: string;
  table_name: string;
  record_id: string | null;
  changed_columns: string[] | null;
  client_id: string | null;
  client_name: string | null;
  total: number;
};

export type AuditKind = "view" | "change";

export type AuditFilters = {
  from: string;
  to: string;
  staff: string | null;
  client: string | null;
  kind: AuditKind | null;
  page: number;
};

export const AUDIT_PAGE_SIZE = 100;
/** Máximo de dias de uma vez (a base de dados recusa mais). */
export const AUDIT_MAX_DAYS = 366;

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/** O que se vê: consultas (abrir) com nome próprio, quando o registo diz o que se abriu. */
const VIEW_LABELS: Record<string, string> = {
  "public.clients": "Ficha do cliente",
  "public.clients_export": "Exportação da lista de clientes",
  "public.leave_documents": "Comprovativo de ausência",
  "clinical.record": "Ficha clínica",
  "clinical.extras": "Ficha clínica (anexos e documentos)",
  "clinical.exercise_plans": "Planos de exercícios",
  "clinical.documents": "Documento clínico",
  "clinical.attachments": "Anexo da ficha clínica",
  "clinical.consents": "Consentimento assinado",
  "audit.log": "Registo de auditoria",
};

const TABLE_LABELS: Record<string, string> = {
  "public.clients": "Ficha do cliente",
  "public.appointments": "Marcação",
  "public.agenda_blocks": "Bloqueio da agenda",
  "public.booking_waitlist": "Lista de espera (consultas)",
  "public.booking_waitlist_settings": "Definições da lista de espera",
  "public.client_consents": "Autorização de mensagens",
  "public.client_insurances": "Seguro do cliente",
  "public.client_credentials": "Credencial do seguro",
  "public.client_packs": "Pack do cliente",
  "public.client_pack_changes": "Mudança de pack",
  "public.client_merges": "Junção de fichas",
  "public.client_imports": "Importação de clientes",
  "public.manual_payments": "Pagamento",
  "public.cash_closings": "Fecho de caixa",
  "public.sale_drafts": "Venda a meio (Caixa)",
  "public.payment_invoices": "Fatura de um pagamento",
  "public.invoice_jobs": "Emissão de fatura",
  "public.online_payments": "Pagamento online",
  "public.payment_requests": "Pedido de pagamento",
  "public.credit_ledger": "Reposição do Pilates",
  "public.class_enrollments": "Inscrição numa aula",
  "public.class_memberships": "Lugar fixo no Pilates",
  "public.class_sessions": "Aula de Pilates",
  "public.class_templates": "Turma de Pilates",
  "public.pilates_plans": "Mensalidade do Pilates",
  "public.pilates_products": "Preçário do Pilates",
  "public.pilates_settings": "Definições do Pilates",
  "public.waitlist_entries": "Lista de espera (Pilates)",
  "public.staff_members": "Pessoa da equipa",
  "public.staff_permission_overrides": "Acessos de uma pessoa",
  "public.role_permissions": "Níveis de acesso",
  "public.staff_disciplines": "Especialidades de uma pessoa",
  "public.staff_services": "Serviços de uma pessoa",
  "public.staff_resource_preferences": "Salas de uma pessoa",
  "public.staff_costs": "Custo de um profissional",
  "public.working_hours": "Horário",
  "public.time_off": "Ausência na agenda",
  "public.time_clock_events": "Registo de ponto",
  "public.leave_requests": "Pedido de férias ou ausência",
  "public.leave_documents": "Comprovativo de ausência",
  "public.hr_settings": "Definições do ponto",
  "public.disciplines": "Especialidade",
  "public.services": "Serviço",
  "public.service_resources": "Salas de um serviço",
  "public.resources": "Sala",
  "public.clinic_closures": "Encerramento",
  "public.closure_settings": "Definições dos encerramentos",
  "public.discounts": "Desconto",
  "public.pack_types": "Tipo de pack",
  "public.pack_type_services": "Serviços de um pack",
  "public.products": "Produto",
  "public.product_stock_moves": "Movimento de stock",
  "public.stock_settings": "Definições do stock",
  "public.insurers": "Seguro ou subsistema",
  "public.insurance_act_codes": "Código de ato do seguro",
  "public.portal_settings": "Definições da área de cliente",
  "public.online_payment_settings": "Definições dos pagamentos online",
  "public.invoicing_settings": "Definições da faturação",
  "public.message_settings": "Definições das mensagens",
  "public.campaigns": "Campanha",
  "public.survey_questions": "Pergunta do inquérito",
  "public.survey_responses": "Resposta ao inquérito",
  "public.site_settings": "Dados do site",
  "public.site_promotions": "Promoção do site",
  "public.expenses": "Despesa",
  "public.expense_recurring": "Despesa fixa",
  "public.expense_imports": "Importação de despesas",
  "public.launch_tasks": "Passo do arranque",
  "public.no_show_contacts": "Contacto após falta",
  "public.document_emails": "Documento enviado por email",
  "public.clinical_templates": "Modelo da ficha clínica",
  "public.consent_templates": "Texto de consentimento",
  "public.exercises": "Exercício da biblioteca",
  "clinical.entries": "Registo clínico",
  "clinical.addenda": "Acrescento a um registo clínico",
  "clinical.episodes": "Acompanhamento clínico",
  "clinical.episode_staff": "Profissional de um acompanhamento",
  "clinical.episode_events": "Alta ou reabertura",
  "clinical.alerts": "Alerta clínico",
  "clinical.access_grants": "Acesso à ficha clínica com motivo",
  "clinical.restricted_authorizations": "Autorização (especialidade reservada)",
  "clinical.attachments": "Anexo da ficha clínica",
  "clinical.consents": "Consentimento assinado",
  "clinical.questionnaires": "Questionário antes da consulta",
  "clinical.documents": "Documento clínico",
  "clinical.exercise_plans": "Plano de exercícios",
  "clinical.exercise_plan_items": "Exercício de um plano",
};

const ACTION_LABELS: Record<AuditRow["action"], string> = {
  VIEW: "Abriu",
  INSERT: "Criou",
  UPDATE: "Mudou",
  DELETE: "Apagou",
};

/** Colunas que mudam sozinhas e não dizem nada a quem lê. */
const QUIET_COLUMNS = new Set(["updated_at", "updated_by"]);

const COLUMN_LABELS: Record<string, string> = {
  full_name: "nome",
  display_name: "nome curto",
  email: "email",
  phone: "telemóvel",
  phone_alt: "telemóvel alternativo",
  contacts: "contactos",
  nif: "NIF",
  birth_date: "data de nascimento",
  address: "morada",
  profession: "profissão",
  sex: "sexo",
  notes: "notas",
  note: "nota",
  status: "estado",
  starts_at: "início",
  ends_at: "fim",
  staff_id: "profissional",
  service_id: "serviço",
  resource_id: "sala",
  client_id: "cliente",
  price_cents: "preço",
  amount_cents: "valor",
  discount_id: "desconto",
  discount_cents: "desconto",
  is_active: "ativo",
  role_id: "nível de acesso",
  voided_at: "anulado",
  void_reason: "motivo da anulação",
  cancelled_at: "cancelado",
  cancel_reason: "motivo do cancelamento",
  method: "forma de pagamento",
  body: "texto",
  data: "respostas",
  pain_vas: "dor (EVA)",
  body_map: "mapa do corpo",
  closed_at: "fim do acompanhamento",
  close_reason: "motivo do fim",
  granted: "autorizado",
  client_confirmed_at: "confirmação do cliente",
  standby_at: "stand-by",
  allow_overlap: "sobreposição",
  merged_into: "junta a outra ficha",
  user_id: "conta",
};

export function auditKey(schema: string, table: string): string {
  return `${schema}.${table}`;
}

/** O que foi aberto ou mudado, em português (o nome técnico só se não houver outro). */
export function auditWhat(
  row: Pick<AuditRow, "action" | "table_schema" | "table_name">,
): string {
  const key = auditKey(row.table_schema, row.table_name);
  if (row.action === "VIEW")
    return VIEW_LABELS[key] ?? TABLE_LABELS[key] ?? key;
  return TABLE_LABELS[key] ?? key;
}

export function auditAction(action: AuditRow["action"]): string {
  return ACTION_LABELS[action] ?? action;
}

/** Quem fez: pessoa da equipa, o próprio cliente (área de cliente) ou a plataforma. */
export function auditWho(
  row: Pick<AuditRow, "actor_kind" | "actor_name">,
): string {
  if (row.actor_kind === "system") return "Plataforma (automático)";
  if (row.actor_kind === "removed") return "Conta já apagada";
  if (row.actor_kind === "client")
    return `${row.actor_name ?? "Cliente"} (área de cliente)`;
  return row.actor_name ?? "Pessoa da equipa";
}

/** Os campos que mudaram (só nomes), sem os que mudam sozinhos. */
export function auditColumns(columns: string[] | null): string[] {
  if (!columns) return [];
  return columns
    .filter((c) => !QUIET_COLUMNS.has(c))
    .map((c) => COLUMN_LABELS[c] ?? c.replaceAll("_", " "));
}

function pick(v: string | string[] | undefined): string | undefined {
  return Array.isArray(v) ? v[0] : v;
}

/** Filtros do endereço (`?de=&ate=&pessoa=&cliente=&tipo=&pagina=`); por omissão, os últimos 7 dias. */
export function parseAuditFilters(
  params: Record<string, string | string[] | undefined>,
  today: string,
): AuditFilters {
  let to = pick(params.ate);
  if (!to || !isDateKey(to) || to > today) to = today;
  let from = pick(params.de);
  if (!from || !isDateKey(from) || from > to) from = addDays(to, -6);
  if (addDays(from, AUDIT_MAX_DAYS) < to) from = addDays(to, -AUDIT_MAX_DAYS);
  const staff = pick(params.pessoa);
  const client = pick(params.cliente);
  const kind = pick(params.tipo);
  const page = Number.parseInt(pick(params.pagina) ?? "1", 10);
  return {
    from,
    to,
    staff: staff && UUID.test(staff) ? staff : null,
    client: client && UUID.test(client) ? client : null,
    kind: kind === "consultas" ? "view" : kind === "mudancas" ? "change" : null,
    page: Number.isFinite(page) && page >= 1 ? Math.min(page, 1000) : 1,
  };
}

/** O endereço com os filtros (para os links, a paginação e a exportação). */
export function auditQuery(
  f: AuditFilters,
  changes: Partial<AuditFilters> = {},
): string {
  const v = { ...f, ...changes };
  const q = new URLSearchParams({ de: v.from, ate: v.to });
  if (v.staff) q.set("pessoa", v.staff);
  if (v.client) q.set("cliente", v.client);
  if (v.kind) q.set("tipo", v.kind === "view" ? "consultas" : "mudancas");
  if (v.page > 1) q.set("pagina", String(v.page));
  return q.toString();
}

function csvCell(v: string) {
  return /[";\r\n]/.test(v) ? `"${v.replaceAll('"', '""')}"` : v;
}

/** CSV para o Excel (`;`), com a data e hora já em hora de Lisboa. */
export function auditCsv(
  rows: AuditRow[],
  formatWhen: (iso: string) => string,
): string {
  const head = ["Quando", "Quem", "Ação", "O quê", "Cliente", "Campos mudados"];
  const lines = rows.map((r) => [
    formatWhen(r.occurred_at),
    auditWho(r),
    auditAction(r.action),
    auditWhat(r),
    r.client_name ?? "",
    auditColumns(r.changed_columns).join(", "),
  ]);
  return [head, ...lines].map((l) => l.map(csvCell).join(";")).join("\r\n");
}
