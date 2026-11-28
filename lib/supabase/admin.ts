import "server-only";
import { createClient } from "@supabase/supabase-js";
import { supabaseUrl } from "./config";

// Cliente com a CHAVE SECRETA do Supabase: só no servidor, só para o administrador
// criar/editar acessos. Nunca usar em componente do navegador.
export function criarClienteAdmin() {
  const chave = process.env.SUPABASE_SECRET_KEY;
  if (!chave) return null;
  return createClient(supabaseUrl, chave, { auth: { persistSession: false, autoRefreshToken: false } });
}
