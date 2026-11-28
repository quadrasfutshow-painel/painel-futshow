import { exigirTela } from "@/lib/acesso";
import { EmConstrucao } from "../em-construcao";

export default async function Configuracoes() {
  const acesso = await exigirTela("configuracoes");
  void acesso;
  return (
    <EmConstrucao
      etapa={9}
      descricao="Parâmetros do sistema."
      itens={[
        "Tabela de tarifas de diária",
        "Carência (3 dias)",
      ]}
    />
  );
}
