import Image from "next/image";
import { redirect } from "next/navigation";
import { acessoAtual } from "@/lib/acesso";
import { FormTrocarSenha } from "./form-trocar-senha";

export const metadata = { title: "Criar senha | Guinas Park" };

export default async function TrocarSenha() {
  const eu = await acessoAtual();
  if (!eu) redirect("/sem-acesso");

  return (
    <main className="flex min-h-screen items-center justify-center px-4 py-10">
      <div className="w-full max-w-sm">
        <div className="mb-6 flex flex-col items-center text-center">
          <Image src="/logo.jpg" alt="Guinas Park" width={88} height={88} className="rounded-full" />
          <h1 className="mt-4 text-xl font-semibold">Olá{eu.nome ? `, ${eu.nome}` : ""}!</h1>
          <p className="text-sm text-suave">
            {eu.trocarSenha
              ? "Crie a sua senha pessoal para continuar. Só você vai saber essa senha."
              : "Escolha uma nova senha."}
          </p>
        </div>
        <div className="rounded-2xl border border-borda bg-painel p-6">
          <FormTrocarSenha />
        </div>
      </div>
    </main>
  );
}
