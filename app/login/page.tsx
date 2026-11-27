import Image from "next/image";
import { supabaseConfigurado } from "@/lib/supabase/config";
import { FormLogin } from "./form-login";

export const metadata = { title: "Entrar | Guinas Park" };

export default function PaginaLogin() {
  return (
    <main className="flex min-h-screen items-center justify-center px-4 py-10">
      <div className="w-full max-w-sm">
        <div className="mb-8 flex flex-col items-center text-center">
          <Image
            src="/logo.jpg"
            alt="Guinas Park — Gestão de Frotas"
            width={112}
            height={112}
            priority
            className="rounded-full"
          />
          <h1 className="mt-4 text-xl font-semibold">Painel Operacional</h1>
          <p className="text-sm text-suave">Guinas Park · Barra Funda</p>
        </div>

        <div className="rounded-2xl border border-borda bg-painel p-6">
          {!supabaseConfigurado && (
            <p className="mb-4 rounded-lg border border-marca/40 bg-marca/10 p-3 text-sm text-marca">
              Banco de dados ainda não configurado. O login funcionará depois que o Supabase for
              conectado.
            </p>
          )}
          <FormLogin />
        </div>
      </div>
    </main>
  );
}
