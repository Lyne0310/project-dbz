// =====================================================================
// CONFIGURATION SUPABASE
// Remplacez ces deux valeurs par celles de votre projet Supabase :
// Supabase > Project Settings > API > « Project URL » et « anon public ».
//
// La clé « anon » est faite pour être publique : la sécurité des données
// est assurée par les règles RLS de la base. Ne mettez JAMAIS ici la clé
// « service_role » ni une clé d'API d'IA.
// =====================================================================
export const SUPABASE_URL = 'https://VOTRE-PROJET.supabase.co';
export const SUPABASE_ANON_KEY = 'VOTRE_CLE_ANON_PUBLIQUE';

export const isConfigured = () =>
  /^https:\/\/[a-z0-9-]+\.supabase\.co$/.test(SUPABASE_URL) && SUPABASE_ANON_KEY.length > 40;
