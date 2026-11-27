import { EmConstrucao } from "../em-construcao";

export default function Veiculos() {
  return (
    <EmConstrucao
      etapa={5}
      descricao="Ficha de cada veículo pela placa."
      itens={[
        "Busca por placa",
        "Histórico completo: estadias, avarias, diárias, orçamentos e saídas",
        "Registrar saída: como saiu e condutor (opcional)",
      ]}
    />
  );
}
