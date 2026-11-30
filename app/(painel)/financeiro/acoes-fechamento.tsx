"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { Download } from "lucide-react";
import { NOME_CATEGORIA, type Categoria, type Resultado } from "@/lib/tipos";
import { gerarFechamento, marcarEnviado } from "./actions";

export function AcoesFechamento({
  mes,
  nomeMes,
  categoria,
  encerrado,
  situacao,
  temLinhas,
}: {
  mes: string;
  nomeMes: string;
  categoria: Categoria;
  encerrado: boolean; // mês já terminou
  situacao: "gerado" | "enviado" | null;
  temLinhas: boolean;
}) {
  const router = useRouter();
  const [enviando, iniciar] = useTransition();
  const [confirmar, setConfirmar] = useState<null | "gerar" | "enviar">(null);
  const [erro, setErro] = useState("");

  function executar(acao: () => Promise<Resultado>) {
    setErro("");
    iniciar(async () => {
      const r = await acao();
      if (!r.ok) return setErro(r.erro);
      setConfirmar(null);
      router.refresh();
    });
  }

  const cat = NOME_CATEGORIA[categoria];
  const botao = "rounded-lg px-4 py-2.5 text-sm font-semibold disabled:opacity-60";

  return (
    <div className="space-y-2">
      <div className="flex flex-wrap gap-2">
        {temLinhas && (
          <a
            href={`/financeiro/excel?mes=${mes}&cat=${categoria === "0KM" ? "0km" : "seminovo"}`}
            className={`${botao} inline-flex items-center gap-2 border border-borda hover:border-marca`}
          >
            <Download size={16} />
            {categoria === "0KM" ? "Baixar medição 0 KM (Excel)" : "Baixar Excel Seminovos"}
            {!situacao && " · prévia"}
          </a>
        )}

        {encerrado && situacao !== "enviado" && confirmar === null && (
          <button onClick={() => setConfirmar("gerar")} className={`${botao} bg-marca text-black hover:bg-marca-forte`}>
            {situacao === "gerado" ? "Refazer fechamento" : `Gerar fechamento ${cat} de ${nomeMes}`}
          </button>
        )}
        {situacao === "gerado" && confirmar === null && (
          <button onClick={() => setConfirmar("enviar")} className={`${botao} border border-green-500/60 text-green-400 hover:bg-green-500/10`}>
            Marcar como enviado
          </button>
        )}
      </div>

      {confirmar && (
        <div className="rounded-xl border border-borda bg-painel p-4 text-sm">
          <p className="mb-3">
            {confirmar === "gerar"
              ? situacao === "gerado"
                ? "Recalcular e substituir o fechamento já gerado (use se houve alguma correção de datas ou diárias)?"
                : `Gerar o fechamento ${cat} de ${nomeMes}? Os valores ficam congelados.`
              : `Marcar o fechamento ${cat} de ${nomeMes} como enviado à empresa? Depois disso ele não pode mais ser refeito.`}
          </p>
          <div className="flex gap-2">
            <button
              onClick={() => executar(() => (confirmar === "gerar" ? gerarFechamento(mes, categoria) : marcarEnviado(mes, categoria)))}
              disabled={enviando}
              className={`${botao} bg-marca text-black hover:bg-marca-forte`}
            >
              {enviando ? "Processando..." : "Confirmar"}
            </button>
            <button onClick={() => setConfirmar(null)} disabled={enviando} className={`${botao} border border-borda text-suave`}>
              Voltar
            </button>
          </div>
        </div>
      )}

      {erro && (
        <p role="alert" className="text-sm text-perigo">
          {erro}
        </p>
      )}
    </div>
  );
}
