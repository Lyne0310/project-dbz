-- =====================================================================
-- project-dbz — Migration 002 : droits explicites pour les comptes connectés.
-- Les nouveaux projets Supabase n'accordent plus automatiquement l'accès
-- aux tables : on donne ici le strict nécessaire au rôle « authenticated ».
-- Les règles RLS limitent toujours chaque compte à ses propres données.
-- =====================================================================
grant usage on schema public to authenticated;
grant select, update                on public.profiles          to authenticated;
grant select, insert, update        on public.daily_goals       to authenticated;
grant select                        on public.goal_completions  to authenticated;
grant select                        on public.xp_events         to authenticated;
grant select                        on public.user_badges       to authenticated;
grant select                        on public.badge_definitions to authenticated;
grant select, insert, delete        on public.water_logs        to authenticated;
