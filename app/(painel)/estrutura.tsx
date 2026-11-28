"use client";

import { useState } from "react";
import Image from "next/image";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { LogOut, Menu, X } from "lucide-react";
import { menu } from "@/lib/menu";
import { sair } from "@/app/login/actions";

// Estrutura de todas as telas do painel: menu lateral (gaveta no celular) + cabeçalho.
export function Estrutura({
  usuario,
  liberadas,
  children,
}: {
  usuario: string;
  liberadas: string[]; // endereços das telas que esta pessoa pode usar
  children: React.ReactNode;
}) {
  const [aberto, setAberto] = useState(false);
  const pathname = usePathname();
  const itens = menu.filter((m) => liberadas.includes(m.href));
  const atual = menu.find((m) => (m.href === "/" ? pathname === "/" : pathname.startsWith(m.href)));

  return (
    <div className="min-h-screen lg:flex">
      {/* Fundo escuro atrás da gaveta no celular */}
      {aberto && (
        <button
          aria-label="Fechar menu"
          onClick={() => setAberto(false)}
          className="fixed inset-0 z-30 bg-black/60 lg:hidden"
        />
      )}

      <aside
        className={`fixed inset-y-0 left-0 z-40 flex w-64 flex-col border-r border-borda bg-black transition-transform lg:sticky lg:top-0 lg:h-screen lg:translate-x-0 ${
          aberto ? "translate-x-0" : "-translate-x-full"
        }`}
      >
        <div className="flex items-center gap-3 border-b border-borda px-4 py-4">
          <Image src="/logo.jpg" alt="" width={44} height={44} className="rounded-full" />
          <div className="leading-tight">
            <p className="font-semibold">Guinas Park</p>
            <p className="text-xs text-suave">Barra Funda</p>
          </div>
          <button
            aria-label="Fechar menu"
            onClick={() => setAberto(false)}
            className="ml-auto rounded-md p-1 text-suave hover:text-texto lg:hidden"
          >
            <X size={20} />
          </button>
        </div>

        <nav className="flex-1 overflow-y-auto px-2 py-3">
          {itens.map((item) => {
            const ativo = item === atual;
            const Icone = item.icone;
            return (
              <Link
                key={item.href}
                href={item.href}
                onClick={() => setAberto(false)}
                className={`mb-1 flex items-center gap-3 rounded-lg px-3 py-2.5 text-sm font-medium transition ${
                  ativo
                    ? "bg-marca text-black"
                    : "text-zinc-300 hover:bg-painel-2 hover:text-texto"
                }`}
              >
                <Icone size={18} />
                {item.titulo}
              </Link>
            );
          })}
        </nav>

        <div className="border-t border-borda p-3">
          <p className="truncate px-1 pb-2 text-xs text-suave" title={usuario}>
            {usuario}
          </p>
          <form action={sair}>
            <button className="flex w-full items-center gap-2 rounded-lg px-3 py-2 text-sm text-zinc-300 hover:bg-painel-2 hover:text-texto">
              <LogOut size={16} /> Sair
            </button>
          </form>
        </div>
      </aside>

      <div className="min-w-0 flex-1">
        <header className="sticky top-0 z-20 flex h-14 items-center gap-3 border-b border-borda bg-fundo/90 px-4 backdrop-blur lg:px-6">
          <button
            aria-label="Abrir menu"
            onClick={() => setAberto(true)}
            className="rounded-md p-1.5 text-suave hover:text-texto lg:hidden"
          >
            <Menu size={22} />
          </button>
          <h1 className="text-base font-semibold">{atual?.titulo ?? "Painel"}</h1>
        </header>
        <main className="mx-auto max-w-7xl p-4 lg:p-6">{children}</main>
      </div>
    </div>
  );
}
