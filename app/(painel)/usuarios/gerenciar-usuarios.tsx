"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { KeyRound, UserPlus, X } from "lucide-react";
import { formatarDataHora } from "@/lib/datas";
import { ATALHOS, TELAS, type Tela } from "@/lib/telas";
import type { Resultado } from "@/lib/tipos";
import { criarUsuario, definirAtivo, redefinirSenha, salvarAcesso } from "./actions";

export type Usuario = {
  id: string;
  nome: string;
  login: string;
  telas: Tela[];
  verValores: boolean;
  admin: boolean;
  ativo: boolean;
  trocarSenha: boolean;
  ultimoAcesso: string | null;
};

const campo = "w-full rounded-lg border border-borda bg-fundo px-3 py-2.5 outline-none focus:border-marca";

function senhaAleatoria(): string {
  const letras = "ABCDEFGHJKMNPQRSTUVWXYZabcdefghjkmnpqrstuvwxyz23456789";
  const v = crypto.getRandomValues(new Uint32Array(10));
  return Array.from(v, (n) => letras[n % letras.length]).join("");
}

export function GerenciarUsuarios({ usuarios, meuId }: { usuarios: Usuario[]; meuId: string }) {
  const [novo, setNovo] = useState(false);
  const [aberto, setAberto] = useState<string | null>(null);
  const ativos = usuarios.filter((u) => u.ativo);
  const inativos = usuarios.filter((u) => !u.ativo);

  return (
    <div className="space-y-5">
      {!novo ? (
        <button
          onClick={() => setNovo(true)}
          className="inline-flex items-center gap-2 rounded-lg bg-marca px-4 py-2.5 font-semibold text-black hover:bg-marca-forte"
        >
          <UserPlus size={18} /> Novo usuário
        </button>
      ) : (
        <NovoUsuario fechar={() => setNovo(false)} />
      )}

      <ul className="divide-y divide-borda overflow-hidden rounded-2xl border border-borda bg-painel">
        {[...ativos, ...inativos].map((u) => (
          <li key={u.id} className={u.ativo ? "" : "opacity-60"}>
            <button
              onClick={() => setAberto(aberto === u.id ? null : u.id)}
              className="flex w-full flex-wrap items-center gap-x-3 gap-y-1 px-4 py-3 text-left hover:bg-painel-2"
            >
              <span className="font-semibold">{u.nome || u.login}</span>
              <span className="text-sm text-suave">{u.login}</span>
              {u.admin && <span className="rounded bg-marca/15 px-2 py-0.5 text-xs text-marca">Administrador</span>}
              {!u.ativo && <span className="rounded bg-perigo/15 px-2 py-0.5 text-xs text-perigo">Desativado</span>}
              {u.trocarSenha && u.ativo && (
                <span className="rounded bg-yellow-500/15 px-2 py-0.5 text-xs text-yellow-400">Senha provisória</span>
              )}
              <span className="ml-auto text-xs text-suave">
                {u.admin ? "todas as telas" : `${u.telas.length} tela(s)`} ·{" "}
                {u.ultimoAcesso ? `último acesso ${formatarDataHora(u.ultimoAcesso)}` : "nunca entrou"}
              </span>
            </button>
            {aberto === u.id && <EditarUsuario u={u} souEu={u.id === meuId} fechar={() => setAberto(null)} />}
          </li>
        ))}
      </ul>
    </div>
  );
}

function EscolherTelas({
  telas,
  setTelas,
  verValores,
  setVerValores,
}: {
  telas: Tela[];
  setTelas: (t: Tela[]) => void;
  verValores: boolean;
  setVerValores: (v: boolean) => void;
}) {
  const alternar = (t: Tela) => setTelas(telas.includes(t) ? telas.filter((x) => x !== t) : [...telas, t]);
  return (
    <div className="space-y-3">
      <div className="flex flex-wrap items-center gap-2">
        <span className="text-sm text-suave">Atalhos:</span>
        {ATALHOS.map((a) => (
          <button
            key={a.nome}
            type="button"
            onClick={() => {
              setTelas(a.telas);
              setVerValores(a.verValores);
            }}
            className="rounded-lg border border-borda px-3 py-1 text-sm hover:border-marca"
          >
            {a.nome}
          </button>
        ))}
      </div>
      <div className="grid grid-cols-2 gap-2 sm:grid-cols-3">
        {TELAS.map((t) => (
          <label key={t.chave} className="flex items-center gap-2 rounded-lg border border-borda px-3 py-2 text-sm">
            <input
              type="checkbox"
              checked={telas.includes(t.chave)}
              onChange={() => alternar(t.chave)}
              className="h-4 w-4 accent-[#ff6b1a]"
            />
            {t.nome}
            {t.chave === "usuarios" && <span className="text-xs text-suave">(criar acessos)</span>}
          </label>
        ))}
      </div>
      <label className="flex items-center gap-2 text-sm">
        <input
          type="checkbox"
          checked={verValores}
          onChange={(e) => setVerValores(e.target.checked)}
          className="h-4 w-4 accent-[#ff6b1a]"
        />
        Pode ver valores (diárias na ficha do veículo e totais)
      </label>
    </div>
  );
}

function useAcao() {
  const router = useRouter();
  const [enviando, iniciar] = useTransition();
  const [erro, setErro] = useState("");
  const [aviso, setAviso] = useState("");
  const executar = (acao: () => Promise<Resultado>, depois?: () => void, mensagem?: string) => {
    setErro("");
    setAviso("");
    iniciar(async () => {
      const r = await acao();
      if (!r.ok) return setErro(r.erro);
      if (mensagem) setAviso(mensagem);
      depois?.();
      router.refresh();
    });
  };
  return { enviando, erro, aviso, executar };
}

function NovoUsuario({ fechar }: { fechar: () => void }) {
  const { enviando, erro, executar } = useAcao();
  const [nome, setNome] = useState("");
  const [login, setLogin] = useState("");
  const [senha, setSenha] = useState(() => senhaAleatoria());
  const [telas, setTelas] = useState<Tela[]>([]);
  const [verValores, setVerValores] = useState(false);
  const [criado, setCriado] = useState<{ login: string; senha: string } | null>(null);

  if (criado) {
    return (
      <div className="space-y-3 rounded-2xl border border-green-500/40 bg-green-500/10 p-4 text-sm">
        <p className="font-semibold text-green-400">Usuário criado! Passe estes dados para a pessoa:</p>
        <p>
          Login: <b className="text-base">{criado.login}</b>
          <br />
          Senha provisória: <b className="text-base">{criado.senha}</b>
        </p>
        <p className="text-suave">No primeiro acesso, o painel vai pedir para ela criar a própria senha.</p>
        <button onClick={fechar} className="rounded-lg border border-borda px-4 py-2 hover:border-marca">
          Fechar
        </button>
      </div>
    );
  }

  return (
    <form
      onSubmit={(e) => {
        e.preventDefault();
        executar(
          () => criarUsuario({ nome, login, senha, telas, verValores }),
          () => setCriado({ login: login.trim().toLowerCase(), senha }),
        );
      }}
      className="space-y-4 rounded-2xl border border-marca/40 bg-painel p-4"
    >
      <div className="flex items-center justify-between">
        <p className="font-semibold">Novo usuário</p>
        <button type="button" aria-label="Fechar" onClick={fechar} className="text-suave hover:text-texto">
          <X size={20} />
        </button>
      </div>
      <div className="grid gap-3 sm:grid-cols-3">
        <label className="block">
          <span className="mb-1 block text-sm text-suave">Nome *</span>
          <input value={nome} onChange={(e) => setNome(e.target.value)} placeholder="Ex.: Weslley" className={campo} />
        </label>
        <label className="block">
          <span className="mb-1 block text-sm text-suave">Login *</span>
          <input
            value={login}
            onChange={(e) => setLogin(e.target.value.toLowerCase().replace(/\s/g, ""))}
            placeholder="Ex.: weslley (ou e-mail)"
            autoCapitalize="none"
            className={campo}
          />
        </label>
        <label className="block">
          <span className="mb-1 block text-sm text-suave">Senha provisória *</span>
          <div className="flex gap-2">
            <input value={senha} onChange={(e) => setSenha(e.target.value)} className={`${campo} font-mono`} />
            <button
              type="button"
              title="Gerar outra"
              onClick={() => setSenha(senhaAleatoria())}
              className="rounded-lg border border-borda px-3 hover:border-marca"
            >
              <KeyRound size={16} />
            </button>
          </div>
        </label>
      </div>
      <EscolherTelas telas={telas} setTelas={setTelas} verValores={verValores} setVerValores={setVerValores} />
      {erro && (
        <p role="alert" className="text-sm text-perigo">
          {erro}
        </p>
      )}
      <button
        disabled={enviando}
        className="rounded-lg bg-marca px-6 py-2.5 font-semibold text-black hover:bg-marca-forte disabled:opacity-60"
      >
        {enviando ? "Criando..." : "Criar usuário"}
      </button>
    </form>
  );
}

function EditarUsuario({ u, souEu, fechar }: { u: Usuario; souEu: boolean; fechar: () => void }) {
  const { enviando, erro, aviso, executar } = useAcao();
  const [nome, setNome] = useState(u.nome);
  const [telas, setTelas] = useState<Tela[]>(u.telas);
  const [verValores, setVerValores] = useState(u.verValores);
  const [novaSenha, setNovaSenha] = useState("");

  return (
    <div className="space-y-4 border-t border-borda bg-fundo/50 p-4">
      {u.admin ? (
        <p className="text-sm text-suave">Administrador principal: tem todas as telas liberadas.</p>
      ) : (
        <>
          <label className="block max-w-sm">
            <span className="mb-1 block text-sm text-suave">Nome</span>
            <input value={nome} onChange={(e) => setNome(e.target.value)} className={campo} />
          </label>
          <EscolherTelas telas={telas} setTelas={setTelas} verValores={verValores} setVerValores={setVerValores} />
          <button
            disabled={enviando}
            onClick={() => executar(() => salvarAcesso(u.id, { nome, telas, verValores }), undefined, "Acesso salvo.")}
            className="rounded-lg bg-marca px-5 py-2 font-semibold text-black hover:bg-marca-forte disabled:opacity-60"
          >
            Salvar acesso
          </button>
        </>
      )}

      <div className="flex flex-wrap items-end gap-2 border-t border-borda pt-4">
        <label className="block">
          <span className="mb-1 block text-sm text-suave">Redefinir senha (nova senha provisória)</span>
          <div className="flex gap-2">
            <input value={novaSenha} onChange={(e) => setNovaSenha(e.target.value)} className={`${campo} w-48 font-mono`} />
            <button
              type="button"
              title="Gerar"
              onClick={() => setNovaSenha(senhaAleatoria())}
              className="rounded-lg border border-borda px-3 hover:border-marca"
            >
              <KeyRound size={16} />
            </button>
          </div>
        </label>
        <button
          disabled={enviando || !novaSenha}
          onClick={() =>
            executar(() => redefinirSenha(u.id, novaSenha), undefined, `Senha redefinida. Passe para a pessoa: ${novaSenha}`)
          }
          className="rounded-lg border border-borda px-4 py-2.5 text-sm hover:border-marca disabled:opacity-50"
        >
          Redefinir senha
        </button>

        {!souEu && !u.admin && (
          <button
            disabled={enviando}
            onClick={() => executar(() => definirAtivo(u.id, !u.ativo), fechar)}
            className={`ml-auto rounded-lg border px-4 py-2.5 text-sm disabled:opacity-60 ${
              u.ativo ? "border-perigo/60 text-perigo hover:bg-perigo/10" : "border-green-500/60 text-green-400 hover:bg-green-500/10"
            }`}
          >
            {u.ativo ? "Desativar acesso" : "Reativar acesso"}
          </button>
        )}
      </div>

      {erro && (
        <p role="alert" className="text-sm text-perigo">
          {erro}
        </p>
      )}
      {aviso && <p className="text-sm text-green-400">{aviso}</p>}
    </div>
  );
}
