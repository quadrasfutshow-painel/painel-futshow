import { EmConstrucao } from "../em-construcao";

export default function Configuracoes() {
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
