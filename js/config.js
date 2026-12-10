// =====================================================================
// CONFIGURATION SUPABASE
// Remplacez ces deux valeurs par celles de votre projet Supabase :
// Supabase > Project Settings > API > « Project URL » et « anon public ».
//
// La clé « anon » est faite pour être publique : la sécurité des données
// est assurée par les règles RLS de la base. Ne mettez JAMAIS ici la clé
// « service_role » ni une clé d'API d'IA.
// =====================================================================
export const SUPABASE_URL = 'https://rfgdbjkegzmtcwlyflkd.supabase.co';
export const SUPABASE_ANON_KEY = 'sb_publishable_6TziSXlHqqbxUFf9_yiyUA_PzWy0dv9';

export const isConfigured = () =>
  /^https:\/\/[a-z0-9-]+\.supabase\.co$/.test(SUPABASE_URL) && (SUPABASE_ANON_KEY.length > 40 || /^sb_publishable_[A-Za-z0-9_-]{10,}$/.test(SUPABASE_ANON_KEY));

export const APP_VERSION = '3.1.2 — 10/12/2026';
