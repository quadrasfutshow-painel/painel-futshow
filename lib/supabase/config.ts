// Endereço e chave pública do Supabase (vêm do .env.local e das variáveis da Vercel).
// A chave "publishable" é feita para ficar no navegador; a segurança vem das regras (RLS) do banco.
export const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL ?? "";
export const supabaseKey = process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY ?? "";

export const supabaseConfigurado = Boolean(supabaseUrl && supabaseKey);
