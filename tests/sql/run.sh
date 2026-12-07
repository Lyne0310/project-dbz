#!/bin/sh
# Lance les tests SQL sur un Postgres local jetable (port 5433)
set -e
P="psql -h /tmp -p 5433 -U postgres -v ON_ERROR_STOP=1 -q"
$P -c "drop database if exists athletic_test" -c "create database athletic_test"
$P -d athletic_test -f "$(dirname "$0")/supabase_stub.sql"
$P -d athletic_test -f "$(dirname "$0")/../../supabase/migrations/001_init.sql"
$P -d athletic_test -f "$(dirname "$0")/../../supabase/migrations/002_grants.sql"
$P -d athletic_test -f "$(dirname "$0")/test_migration.sql" 2>&1 | grep -E "OK|ÉCHEC|ERROR|ERREUR|TOUS" 
