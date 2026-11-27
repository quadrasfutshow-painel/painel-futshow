import { EmConstrucao } from "../em-construcao";

export default function Entradas() {
  return (
    <EmConstrucao
      etapa={4}
      descricao="Registro de chegada feito pela portaria."
      itens={[
        "Placa (Mercosul ou antiga) e categoria (0 KM / Seminovo) obrigatórias",
        "Data e hora de entrada",
        "Avaria Sim/Não, com descrição e fotos opcionais",
        "Observações",
        "Aviso de placa já no pátio",
      ]}
    />
  );
}
