"use client";

import { createBrowserClient } from "@supabase/ssr";
import { supabaseKey, supabaseUrl } from "./config";

// Cliente do Supabase para o navegador (usa a mesma sessão do login, via cookies).
export function criarClienteNavegador() {
  return createBrowserClient(supabaseUrl, supabaseKey);
}
