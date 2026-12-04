"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { Download } from "lucide-react";
import { criarClienteNavegador } from "@/lib/supabase/client";
import { TABELAS_BACKUP, type Backup } from "@/lib/backup";
import { agoraParaInput, formatarDataHora } from "@/lib/datas";

const PAGINA = 1000;

// Lê todas as tabelas direto do banco (sem passar pelo site) e confere a quantidade antes de salvar o arquivo.
async function gerar(avisar: (texto: string) => void): Promise<Backup> {
  const supabase = criarClienteNavegador();
  const backup: Backup = { sistema: "guinas-park", versao: 1, geradoEm: new Date().toISOString(), tabelas: {} };
  for (const [n, [tabela, chave]] of TABELAS_BACKUP.entries()) {
    avisar(`Copiando ${n + 1} de ${TABELAS_BACKUP.length}...`);
    const linhas: Record<string, unknown>[] = [];
    let total = 0;
    do {
      const r = await supabase
        .from(tabela)
        .select("*", { count: "exact" })
        .order(chave)
        .range(linhas.length, linhas.length + PAGINA - 1);
      if (r.error) throw new Error(tabela);
      total = r.count ?? 0;
      if (r.data.length === 0) break;
      linhas.push(...r.data);
    } while (linhas.length < total);
    if (linhas.length < total) throw new Error(tabela);
    backup.tabelas[tabela] = linhas;
  }
  // Sempre existe pelo menos o próprio administrador: vazio significa que o login caiu.
  if (backup.tabelas.perfis.length === 0) throw new Error("login");
  return backup;
}

export function BotaoBackup({ ultimo }: { ultimo: string | null }) {
  const router = useRouter();
  const [andamento, setAndamento] = useState("");
  const [mensagem, setMensagem] = useState<{ ok: boolean; texto: string } | null>(null);

  async function baixar() {
    setMensagem(null);
    try {
      const backup = await gerar(setAndamento);
      const url = URL.createObjectURL(new Blob([JSON.stringify(backup)], { type: "application/json" }));
      const a = document.createElement("a");
      a.href = url;
      a.download = `backup-guinas-park-${agoraParaInput().replace("T", "-").replace(":", "h")}.json`;
      a.click();
      setTimeout(() => URL.revokeObjectURL(url), 60_000);
      await criarClienteNavegador().from("configuracoes").upsert({ chave: "ultimo_backup", valor: backup.geradoEm });
      setMensagem({
        ok: true,
        texto: `Backup baixado: ${backup.tabelas.veiculos.length} carros e ${backup.tabelas.estadias.length} passagens pelo pátio. Guarde o arquivo fora deste computador também.`,
      });
      router.refresh();
    } catch {
      setMensagem({ ok: false, texto: "Não foi possível copiar tudo. Nenhum arquivo foi salvo. Atualize a página e tente de novo." });
    } finally {
      setAndamento("");
    }
  }

  return (
    <div className="space-y-3">
      <p className="text-sm text-suave">
        Baixa todos os dados do painel em um arquivo, menos as fotos de avaria. Faça uma vez por semana. O arquivo tem valores e
        dados de clientes: não envie em grupos.
      </p>
      <div className="flex flex-wrap items-center gap-3">
        <button
          type="button"
          onClick={baixar}
          disabled={Boolean(andamento)}
          className="inline-flex items-center gap-2 rounded-lg bg-marca px-4 py-2.5 font-semibold text-black hover:bg-marca-forte disabled:opacity-60"
        >
          <Download size={16} /> {andamento || "Baixar backup"}
        </button>
        <span className="text-sm text-suave">{ultimo ? `Último backup: ${formatarDataHora(ultimo)}` : "Nenhum backup feito ainda."}</span>
      </div>
      {mensagem && (
        <p role="status" className={`text-sm ${mensagem.ok ? "text-green-400" : "text-perigo"}`}>
          {mensagem.texto}
        </p>
      )}
    </div>
  );
}
