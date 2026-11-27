import { EmConstrucao } from "../em-construcao";

export default function Aprovacao() {
  return (
    <EmConstrucao
      etapa={4}
      descricao="Conferência das entradas e definição da diária."
      itens={[
        "Duas colunas: 0 KM e Seminovos",
        "Conferir avarias e fotos",
        "Definir o valor da diária",
      ]}
    />
  );
}
