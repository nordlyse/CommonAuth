#!/bin/sh
set -eu
export PGPASSWORD=postgres
HOST=atomiccrm-db
DB=atomiccrm
USER=postgres

echo "Waiting for the auth schema"
until psql -h "$HOST" -U "$USER" -d "$DB" -v ON_ERROR_STOP=1 -c "select 1 from auth.users limit 0" >/dev/null 2>&1; do
  sleep 2
done

psql -h "$HOST" -U "$USER" -d "$DB" -v ON_ERROR_STOP=1 <<'SQL'
GRANT USAGE ON SCHEMA auth TO anon, authenticated, service_role;
GRANT EXECUTE ON ALL FUNCTIONS IN SCHEMA auth TO anon, authenticated, service_role;
CREATE OR REPLACE FUNCTION public.get_note_attachments_function_url()
RETURNS text
LANGUAGE sql
AS $$ SELECT ''::text $$;
SQL

for file in /migrations/*.sql; do
  base=$(basename "$file")
  if [ "$base" = "20260304104600_note_attachments_trigger.sql" ]; then
    echo "Skipping $base"
    continue
  fi
  applied=$(psql -h "$HOST" -U "$USER" -d "$DB" -tA -c "select 1 from app_migrate.applied where name = '$base'")
  if [ "$applied" = "1" ]; then
    continue
  fi
  echo "Applying $base"
  sed -E \
    -e '/[Cc][Rr][Ee][Aa][Tt][Ee] [Ee][Xx][Tt][Ee][Nn][Ss][Ii][Oo][Nn].*pgjwt/d' \
    -e '/[Dd][Rr][Oo][Pp] [Ee][Xx][Tt][Ee][Nn][Ss][Ii][Oo][Nn].*pgjwt/d' \
    -e '/[Cc][Rr][Ee][Aa][Tt][Ee] [Ee][Xx][Tt][Ee][Nn][Ss][Ii][Oo][Nn].*pg_net/d' \
    -e '/[Dd][Rr][Oo][Pp] [Ee][Xx][Tt][Ee][Nn][Ss][Ii][Oo][Nn].*pg_net/d' \
    -e '/[Cc][Rr][Ee][Aa][Tt][Ee] [Ee][Xx][Tt][Ee][Nn][Ss][Ii][Oo][Nn].*"http"/d' \
    "$file" > /tmp/step.sql
  psql -h "$HOST" -U "$USER" -d "$DB" -v ON_ERROR_STOP=1 --single-transaction -f /tmp/step.sql
  psql -h "$HOST" -U "$USER" -d "$DB" -v ON_ERROR_STOP=1 -c "insert into app_migrate.applied(name) values ('$base')"
done

psql -h "$HOST" -U "$USER" -d "$DB" -v ON_ERROR_STOP=1 -f /allow-portal-users.sql
psql -h "$HOST" -U "$USER" -d "$DB" -v ON_ERROR_STOP=1 <<'SQL'
GRANT USAGE ON SCHEMA public TO anon, authenticated, service_role;
GRANT USAGE, SELECT ON ALL SEQUENCES IN SCHEMA public TO anon, authenticated, service_role;
GRANT EXECUTE ON ALL FUNCTIONS IN SCHEMA public TO anon, authenticated, service_role;
SQL
echo "Atomic CRM schema is ready"
