import { EmConstrucao } from "../em-construcao";

export default function Oficina() {
  return (
    <EmConstrucao
      etapa={6}
      descricao="Orçamentos de serviços por veículo."
      itens={[
        "Placa escolhida entre os veículos no pátio e modelo",
        "Serviços linha a linha: quantidade, descrição e valor",
        "Total somado automaticamente",
        "PDF no modelo Guinas Park",
      ]}
    />
  );
}
