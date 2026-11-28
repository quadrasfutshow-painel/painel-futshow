import { sair } from "@/app/login/actions";

export const metadata = { title: "Sem acesso | Guinas Park" };

export default function SemAcesso() {
  return (
    <main className="flex min-h-screen items-center justify-center px-4">
      <div className="max-w-sm rounded-2xl border border-borda bg-painel p-6 text-center">
        <h1 className="text-lg font-semibold">Sem acesso</h1>
        <p className="mt-2 text-sm text-suave">
          Seu usuário está desativado ou ainda não tem nenhuma tela liberada. Fale com o administrador.
        </p>
        <form action={sair} className="mt-5">
          <button className="w-full rounded-lg bg-marca py-2.5 font-semibold text-black hover:bg-marca-forte">Sair</button>
        </form>
      </div>
    </main>
  );
}
