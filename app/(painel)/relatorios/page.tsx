import { exigirTela } from "@/lib/acesso";
import { EmConstrucao } from "../em-construcao";

export default async function Relatorios() {
  const acesso = await exigirTela("relatorios");
  void acesso;
  return (
    <EmConstrucao
      etapa={9}
      descricao="Relatórios da operação."
      itens={[
        "A definir com o uso do sistema",
      ]}
    />
  );
}
