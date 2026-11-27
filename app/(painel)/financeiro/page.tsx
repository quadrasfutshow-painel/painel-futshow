import { EmConstrucao } from "../em-construcao";

export default function Financeiro() {
  return (
    <EmConstrucao
      etapa={7}
      descricao="Cobrança de diárias e histórico por placa."
      itens={[
        "Diárias por mês, com carência de 3 dias por estadia",
        "Fechamento mensal de todos os veículos de uma vez",
        "Exportação em Excel",
      ]}
    />
  );
}
