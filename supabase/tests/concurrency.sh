#!/usr/bin/env bash
# -----------------------------------------------------------------------------
# Teste de concorrência da agenda: pedidos AO MESMO TEMPO para a mesma hora.
#   1. Dois pedidos exclusivos para o mesmo profissional → só 1 passa.
#   2. Três pedidos em paralelo (limite 2) para o mesmo profissional → só 2 passam.
# Cada pedido abre a sua transação e espera antes de confirmar, para garantir
# que os pedidos se cruzam de facto.
#
# Uso: bash supabase/tests/concurrency.sh   (com `npx supabase db start` a correr)
# -----------------------------------------------------------------------------
set -euo pipefail

DB_URL="${DB_URL:-postgresql://postgres:postgres@127.0.0.1:54322/postgres}"
TMP="$(mktemp -d)"
STAFF_A='cc000000-0000-0000-0000-00000000000a'
STAFF_B='cc000000-0000-0000-0000-00000000000b'
SVC_SOLO='cc100000-0000-0000-0000-000000000001'
SVC_PAR='cc100000-0000-0000-0000-000000000002'
CLIENT='cc200000-0000-0000-0000-000000000001'

sql() { psql "$DB_URL" -X -q -v ON_ERROR_STOP=1 "$@"; }

cleanup_db() {
  sql <<SQL >/dev/null 2>&1 || true
delete from public.appointments where staff_id in ('$STAFF_A', '$STAFF_B');
delete from public.staff_services where staff_id in ('$STAFF_A', '$STAFF_B');
delete from public.working_hours where staff_id in ('$STAFF_A', '$STAFF_B');
delete from public.services where id in ('$SVC_SOLO', '$SVC_PAR');
delete from public.staff_members where id in ('$STAFF_A', '$STAFF_B');
delete from public.clients where id = '$CLIENT';
SQL
}
trap 'cleanup_db; rm -rf "$TMP"' EXIT
cleanup_db

sql <<SQL
insert into public.staff_members (id, full_name, display_name, email, role_id) values
  ('$STAFF_A', 'Concorrência A', 'A', 'conc-a@teste.pt', 'clinician'),
  ('$STAFF_B', 'Concorrência B', 'B', 'conc-b@teste.pt', 'clinician');
insert into public.working_hours (staff_id, weekday, start_time, end_time)
select s, d, '08:00', '20:00' from unnest(array['$STAFF_A', '$STAFF_B']::uuid[]) s, generate_series(1, 6) d;
insert into public.services (id, discipline_id, name, duration_min, max_parallel) values
  ('$SVC_SOLO', 'physio', 'Concorrência individual', 45, 1),
  ('$SVC_PAR',  'physio', 'Concorrência paralelo',   45, 2);
insert into public.staff_services (staff_id, service_id) values
  ('$STAFF_A', '$SVC_SOLO'), ('$STAFF_B', '$SVC_PAR');
insert into public.clients (id, full_name) values ('$CLIENT', 'Cliente Concorrência');
SQL

# Marca e espera $1 segundos antes de confirmar. Serviço $2, profissional $3, sala $4.
book() {
  local wait="$1" svc="$2" staff="$3" room="$4"
  sql -c "begin;
    insert into public.appointments (client_id, service_id, staff_id, resource_id, starts_at, ends_at)
    values ('$CLIENT', '$svc', '$staff', (select id from public.resources where name = '$room'),
            '2027-02-01 10:00 Europe/Lisbon', '2027-02-01 10:45 Europe/Lisbon');
    select pg_sleep($wait);
    commit;"
}

count() {
  sql -t -A -c "select count(*) from public.appointments where staff_id = '$1' and status = 'confirmed'"
}

fail=0

# --- Cenário 1: dois pedidos exclusivos, salas diferentes, mesmo profissional ---
( book 1.5 "$SVC_SOLO" "$STAFF_A" 'Gabinete 1' >"$TMP/a1" 2>&1 ) &
( sleep 0.3; book 0 "$SVC_SOLO" "$STAFF_A" 'Gabinete 2' >"$TMP/a2" 2>&1 ) &
wait || true
n="$(count "$STAFF_A")"
if [ "$n" = "1" ] && grep -q "Conflito de agenda" "$TMP/a1" "$TMP/a2"; then
  echo "ok 1 - dois pedidos simultâneos para o mesmo profissional: só 1 passou"
else
  echo "not ok 1 - esperava 1 marcação, há $n"; cat "$TMP/a1" "$TMP/a2"; fail=1
fi

# --- Cenário 2: três pedidos em paralelo (limite 2) no ginásio -------------------
( book 1.5 "$SVC_PAR" "$STAFF_B" 'Ginásio' >"$TMP/b1" 2>&1 ) &
( sleep 0.2; book 1.0 "$SVC_PAR" "$STAFF_B" 'Ginásio' >"$TMP/b2" 2>&1 ) &
( sleep 0.4; book 0 "$SVC_PAR" "$STAFF_B" 'Ginásio' >"$TMP/b3" 2>&1 ) &
wait || true
n="$(count "$STAFF_B")"
if [ "$n" = "2" ] && grep -q "Conflito de agenda" "$TMP/b1" "$TMP/b2" "$TMP/b3"; then
  echo "ok 2 - três pedidos simultâneos com limite 2: só 2 passaram"
else
  echo "not ok 2 - esperava 2 marcações, há $n"; cat "$TMP/b1" "$TMP/b2" "$TMP/b3"; fail=1
fi

exit "$fail"
