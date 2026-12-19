#!/bin/sh
# Lance les tests SQL sur un Postgres local jetable (port 5433)
set -e
D="$(cd "$(dirname "$0")" && pwd)"
M="$D/../../supabase/migrations"
P="psql -h /tmp -p 5433 -U postgres -v ON_ERROR_STOP=1 -q"
fresh() { $P -c "drop database if exists t_$1" -c "create database t_$1"; $P -d t_$1 -f "$D/supabase_stub.sql"; }
# 1) migrations 001 + 002
fresh a; $P -d t_a -f "$M/001_init.sql"; $P -d t_a -f "$M/002_grants.sql"
$P -d t_a -f "$D/test_migration.sql" 2>&1 | grep -E "OK|ÉCHEC|ERROR|TOUS"
# 2) migrations 001 + 002 + 003
fresh b; for f in 001_init 002_grants 003_entrainement; do $P -d t_b -f "$M/$f.sql"; done
$P -d t_b -f "$D/test_003.sql" 2>&1 | grep -E "OK|ÉCHEC|ERROR|PASSÉS"
# 3) migrations 001 → 004
fresh c; for f in 001_init 002_grants 003_entrainement 004_nutrition_seances; do $P -d t_c -f "$M/$f.sql"; done
$P -d t_c -f "$D/test_003.sql" 2>&1 | grep -E "ÉCHEC|ERROR|PASSÉS"
fresh d; for f in 001_init 002_grants 003_entrainement 004_nutrition_seances; do $P -d t_d -f "$M/$f.sql"; done
$P -d t_d -f "$D/test_004.sql" 2>&1 | grep -E "OK|ÉCHEC|ERROR|PASSÉS"
fresh e; for f in 001_init 002_grants 003_entrainement 004_nutrition_seances 005_rangs; do $P -d t_e -f "$M/$f.sql"; done
$P -d t_e -f "$D/test_005.sql" 2>&1 | grep -E "OK|ÉCHEC|ERROR|PASSÉS"
fresh f; for f in 001_init 002_grants 003_entrainement 004_nutrition_seances 005_rangs 006_rangs_v2; do $P -d t_f -f "$M/$f.sql"; done
$P -d t_f -f "$D/test_006.sql" 2>&1 | grep -E "OK|ÉCHEC|ERROR|PASSÉS"
fresh g; for f in 001_init 002_grants 003_entrainement 004_nutrition_seances 005_rangs 006_rangs_v2 007_photos_aliments; do $P -d t_g -f "$M/$f.sql"; done
$P -d t_g -f "$D/test_007.sql" 2>&1 | grep -E "OK|ÉCHEC|ERROR|PASSÉS"
