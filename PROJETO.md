# Painel Operacional Guinas Park — Barra Funda

Arquivo de estado do projeto: decisões tomadas e onde paramos.
Atualizado a cada etapa, para que nada se perca entre conversas.

> **Status (29/11/2026):** etapas 4 a 7 + Programações testadas (Entradas, Aprovação, Veículos, Orçamentos,
> Oficina, PDF, Financeiro e agenda de retiradas). Planilhas atuais analisadas (estoque, orçamentos, agendamentos).
> Usuários com telas liberadas por pessoa: feito, testado e publicado.
> Dashboard: feito (aceito em 29/11; conferir os números quando houver dados). 
> Relatórios: feito e testado com placas TST (29/11). Configurações: feito e testado (29/11). Todas as 11 telas prontas.
> Banco: migrations em `supabase/migrations/` — todas já rodadas no Supabase (até 20261130000000, fechamento por categoria).
> Cálculo das diárias: `lib/diarias.ts`, testado com `npm test` (18 testes).
> **30/11/2026:** estoque real importado (422 no pátio + 381 saídas; 21 carros para entrada manual). Financeiro
> 0 KM e Seminovos com a regra da medição do cliente (seção 6), abas por categoria, Excel no layout do cliente e
> fechamento por categoria.
> Testes no banco real: usar placas `TST...` e apagar com `supabase/testes/limpar_placas_teste.sql`.
>
> Atenção: o envio ao GitHub (`git push`) é feito pelo usuário no PowerShell (o app bloqueia o envio automático).

---

## 1. Identidade

- Nome do sistema: **Guinas Park** — logo "GP Gestão de Frotas" (enviado em 27/11/2026; falta o arquivo original, de preferência PNG transparente).
- Empresa: Guinas Park Estacionamento com Serv Ltda — Rua Inocêncio Tobias, 75, Barra Funda, São Paulo/SP.
- Visual: **tema escuro**, cores **preto, laranja e branco** (do logo). Precisa funcionar bem no celular.
- Nome técnico mantido: repositório e endereço `painel-futshow`.
- Projeto independente do sistema **Controle do Pátio / Contagem semanal**. Não misturar contas, bancos, repositórios ou deploys.

## 2. Contas e serviços (todas no e-mail do projeto, não na conta `esquina60`)

| Serviço | Onde |
|---|---|
| GitHub | `quadrasfutshow-painel/painel-futshow` (privado) |
| Vercel | equipe PAINEL FUTSHOW — https://painel-futshow.vercel.app (publica sozinho a cada envio na branch `main`) |
| Supabase | organização Guinas Park, projeto `painel-guinas-park` (região São Paulo). Cadastro público desligado; usuários criados em Authentication > Users |

Banco: estrutura em `supabase/migrations/` (rodada no SQL Editor). Teste das regras: `supabase/testes/teste_regras.sql` (não deixa dados; todas as linhas devem dar `ok = true`).

Segredos (chaves, senha do banco) nunca vão para o repositório nem para o chat.

Referência visual antiga: `C:\Users\LUCAS\Desktop\painel-operacional\public\painel.html`. O projeto Supabase antigo (`vfllnwjkdtdniwzidwwi`) não existe mais.

---

## 3. Fluxo operacional

```
PORTARIA        →  APROVAÇÃO            →  PÁTIO           →  SAÍDA                →  FINANCEIRO
Entrada            confere avarias         (Oficina, se       "Registrar saída"       diárias: mês seguinte
                   e define a diária       precisar)          na ficha do veículo     oficina: no mesmo dia
```

Cliente único por enquanto: **Stellantis** (campo "empresa" interno, já preenchido, para permitir outras empresas no futuro).

## 4. Menu

1. Dashboard
2. Entradas (portaria)
3. Aprovação
4. Veículos (ficha por placa)
5. Programações (agenda de retiradas — construída em 28/11/2026)
6. Orçamentos (criada em 28/11/2026 a pedido do usuário)
7. Oficina (carros com orçamento aprovado)
8. Financeiro
9. Relatórios
10. Usuários
11. Configurações

Removidos: **Lavagem** e **Retiradas** (a saída passa a ser registrada na ficha do veículo).

## 5. Regras por módulo

### Entradas (portaria)
- Obrigatórios: **placa** e **categoria**.
- Placa nos formatos **Mercosul (ABC1D23)** e **antigo (ABC-1234)**; validada e gravada num formato padrão (maiúsculas, sem traço).
- Categoria: **0 KM** ou **Seminovo**.
- **Data e hora de entrada** (preenchidas com o momento atual, editáveis).
- **Avaria: Sim / Não.** Se "Sim": descrição e **fotos opcionais**.
- **Observações.**
- Removidos: cor, cliente/empresa, localização no pátio, valor da diária, modelo.
- Placa já no pátio → aviso e bloqueio. Placa que já saiu e voltou → nova estadia, histórico mantido.
- A portaria não vê valores.

### Aprovação
- Duas colunas fixas: **0 KM** | **Seminovos**.
- O aprovador confere a avaria e **digita o valor da diária** — cada carro tem seu valor, **sem tabela de tarifas** (decidido em 28/11/2026).
- Só depois de aprovado o veículo conta como "no pátio".
- Entrada errada: o aprovador **cancela** com motivo obrigatório (não é apagada; fica no histórico) e a portaria registra de novo (confirmado em 28/11/2026).

### Veículos (ficha por placa)
- Busca por placa. Ficha com **todo o histórico**: estadias, avarias/fotos, aprovações, mudanças de diária, orçamentos, saídas, valores.
- **Registrar saída** (botão na ficha): **como o carro saiu** (obrigatório, **texto livre**) e **condutor** (opcional). Data, hora e operador gravados automaticamente.
- Saída só de veículo aprovado (o banco já bloqueia).

### Orçamentos e Oficina (refeito em 01/12/2026, a partir da planilha "GERENCIAMENTO FINANCEIRO")
Situações: **Aberto → Enviado → Pendente (aprovado) → Em serviço → Finalizado → Pago**, ou **Cancelado** (motivo obrigatório).
Na tela do orçamento todas as opções ficam disponíveis (pode pular ou voltar); ao pular, as etapas anteriores ganham a mesma data.
- **Clientes:** Stellantis, Stellantis Ticket, Usecar, Via Brasil, Desmob, Particular. Todos seguem o fluxo
  orçamento → enviado → aprovado → serviço, **menos Stellantis Ticket**: o orçamento é feito só para enviar, a aprovação é no
  portal Ticket, e ele **sempre** entra no relatório da oficina.
- **Campos (colunas da planilha):** Nº (sequência única para todos), cliente, Pedido/Nota fiscal (nº da nota do site do governo),
  Após dia 25 (empresas que não recebem nota depois do dia 25 → lança no mês seguinte), OS, Entrada (data do orçamento),
  placa **digitada** (pode estar fora do pátio; se estiver no pátio, fica ligado à passagem e aparece na ficha), modelo
  (opcional, a implementar melhor depois), peça/descrição (linhas), valor. **Nota fiscal (11%) e valor líquido** calculados;
  a alíquota fica em Configurações → Geral.
- Nota fiscal, OS e "após dia 25" podem ser preenchidos a qualquer momento; o resto é editável até ser pago ou cancelado.
- **PDF no modelo da planilha** (faixa preta com logo e endereço, Cliente, Nº/OS, Data, Veículo, Serviços, Total geral).
- **Oficina:** Pendentes (aguardando começar) → Em serviço → Finalizados · aguardando pagamento → Pagos recentemente.
- **Relatório da oficina (Relatórios → mês):** mesmas colunas da planilha, total por cliente, bruto/11%/líquido e Excel com
  linha de TOTAL. Entra no mês da Entrada (ou no seguinte, se "após dia 25"); Ticket sempre, os demais a partir de Pendente.
- **Lavagens de R$ 50 da Stellantis** são as mesmas da medição dos 0 KM (cobradas no Financeiro): **não** viram orçamento.
- **Próxima etapa:** despesas (fixas e gastos gerais, com quem pagou) e fechamento da oficina (bruto − 11% − despesas → 70% Rogério / 30% Agnaldo e acerto).
- Saída do pátio com serviço ainda em oficina: **aviso, sem bloquear**.
- Cobrança **no mesmo dia** (não entra no fechamento mensal de diárias).
- No formulário: Tab segue Qtd → Descrição → Valor; Enter no valor abre nova linha.
- **Futuro — nota fiscal:** ligar cada orçamento à emissão da nota fiscal. Por enquanto o usuário emite **manualmente** no site do governo até o processo estar 100% confiável; depois avaliar automação (ver seção 7 do contexto antigo: confirmar NF-e x NFS-e com a contabilidade, certificado digital só no servidor).

### Financeiro
- Histórico de cobrança por placa.
- **Fechamento mensal**: gera **Excel** com todos os veículos do mês, de uma vez, e marca o mês como "enviado".
- Colunas sugeridas: placa, categoria, entrada, saída, dias no mês, carência, dias cobrados, diária, total.

### Dashboard
- Reflete o novo fluxo: no pátio (0 KM / Seminovo), entradas hoje, aguardando aprovação, orçamentos abertos, saídas hoje, previsão do mês.
- Feito (29/11/2026): cartões de pátio (com aviso de carros há mais de 30 dias), entradas/saídas de hoje, aguardando aprovação,
  retiradas programadas hoje (já saíram/faltam), orçamentos abertos, em oficina (+ concluídos aguardando pagamento),
  valores do mês (diárias até hoje e oficina paga — só com "ver valores") e lista das retiradas de hoje.
  Cada cartão só aparece para quem tem a tela correspondente liberada. Top 10 de carros mais antigos: descartado pelo usuário.

### Relatórios (feito em 29/11/2026)
- Código: `lib/relatorios.ts` (mesma estrutura gera a tela e o Excel em `/relatorios/excel`).
- **Posição do pátio** numa data (fim do dia; hoje = agora): inclui "aguardando aprovação"; dias no pátio, avaria, diária vigente na data.
- **Entradas e saídas** no período (saiu como, condutor, dias no pátio) com saldo.
- **Orçamentos** do período (pela data do orçamento): valor e datas de aprovado/concluído/pago; totais por situação.
- **Retiradas** do período: situação, retirado em, preparo, histórico; retiradas no dia marcado, reagendadas, placa trocada.
- Padrão: dia 1 do mês até hoje; máximo 1 ano por consulta. Sem "ver valores": somem diária e valores (tela e Excel).
- Fechamento de diárias continua só no Financeiro.

### Configurações (feito em 29/11/2026)
- Código: `lib/config.ts` (lê da tabela `configuracoes`), tela em `app/(painel)/configuracoes/`.
- **Carência** (`carencia_dias`, padrão 3, 0 a 30): pede confirmação; vale para a prévia e meses sem fechamento gerado.
  Fechamentos já gerados não mudam.
- **Aviso de carro parado** (`alerta_dias_patio`, padrão 30, 1 a 365): Dashboard e Posição do pátio.
- Salvar grava só o que mudou. Tabela de tarifas: não usada.
- **Histórico de alterações** (só administrador): lê a tabela `auditoria` (`lib/historico.ts`) e mostra em frases,
  por período (padrão últimos 7 dias) e placa. Mostra até 300 linhas. "sistema" = feito pelo SQL Editor ou pelo
  servidor com a chave secreta (ex.: criar/alterar usuários).

### Programações, Relatórios, Usuários, Configurações
- Permanecem.
- **Programações = agenda de retiradas** (substitui a planilha AGENDAMENTOS e a lista de lavagem):
  agenda por dia; placa do pátio, data, hora, quem retira (sugestões), observação, "precisa de preparo/lavagem".
  Ações: **Retirado** (registra a saída do pátio já preenchida), **Não retirou** (vai para Pendentes),
  **Reagendar**, **Trocar carro** (mesmo horário, outra placa) e **Cancelar** — todas com motivo e histórico.
  Lista de preparo de hoje/amanhã com "Preparo feito"; impressão da agenda do dia; aviso na ficha do veículo.
  Um agendamento em aberto por carro. Sem regra de horário para seminovos (decidido em 28/11/2026).
- Configurações: carência (3 dias). Tabela de tarifas **não será usada** (diária digitada por carro).

## 6. Regra de cobrança (medição do cliente, confirmada em 30/11/2026)

Vale para 0 KM e Seminovos, seguindo as planilhas de medição do cliente (outubro/2026). A regra antiga
("contam entrada e saída", usada até 30/11/2026) foi substituída. Código: `lib/diarias.ts` (`npm test`).

1. Cobrança **por mês**, enviada no mês seguinte, com fechamento **separado por categoria**.
2. Cobra cada **noite** no pátio: conta o dia da entrada, **não** conta o dia da saída (Qtd = Final − Início).
3. Carro no pátio no fim do mês paga o **mês inteiro** (31 em outubro, 30 em novembro). Pedido do usuário;
   as planilhas do cliente de outubro cobravam 30.
4. **Carência de 3 diárias** no começo de cada passagem, **atravessando a virada do mês**
   (entrou 31/10 → carência 31/10, 01/11 e 02/11). Nunca fica negativo. Cada volta do carro ganha nova carência.
   (Nas planilhas de outubro, carros que entraram em 29–30/09 não tiveram a carência restante; o usuário confirmou a regra acima.)
5. Mudança no valor da diária vale **só dali para frente** (histórico de valores com data e responsável).
6. **0 KM** — diária R$ 8,00. Todo carro que **sai** paga, no mês da saída: checklist R$ 35,00, lavagem R$ 50,00,
   combustível R$ 35,00 + abastecimento R$ 9,75 (= R$ 44,75) e movimentação R$ 11,25 = **R$ 141,00**.
7. **Seminovos** — diária R$ 10,00. No mês da **entrada**: checklist de entrada R$ 35,00 + recebimento devolução
   R$ 17,75 (uma vez só, não repete na virada do mês). No mês da **saída**: checklist de saída R$ 35,00 +
   movimentação (manobra no dia da saída) R$ 11,25. Em outubro o cliente lançou R$ 17,75 de movimentação em 16 carros:
   o usuário confirmou que a manobra é R$ 11,25.
8. Valores editáveis em **Configurações** (por categoria; a diária sugerida já vem preenchida na aprovação).
   Exceções (serviço não cobrado) o usuário tira na planilha final.
9. Excel "Medição" no layout do cliente (0 KM: colunas A–Q; Seminovos: com Chassi, A–Q), fórmulas
   desconto = carência × diária, devido = SE(Qtd × diária − desconto < 0; 0; …), total = SOMA; data final do carro
   no pátio = último dia do mês e Qtd como número fixo (escolha do usuário). Modelo e Chassi em branco.

Exemplos (diária R$ 10, Seminovo):

| Situação | Resultado no mês |
|---|---|
| Entrou 07/10 e ficou | 25 noites − 3 = 22 × 10 = 220 + 52,75 = **R$ 272,75** |
| Vinha de setembro e saiu 02/10 | 1 noite = 10 + 46,25 = **R$ 56,25** |
| Entrou 01/10 e saiu 13/10 | 12 − 3 = 9 × 10 = 90 + 99,00 = **R$ 189,00** |
| Entrou 31/10, saiu 20/11 | outubro: 0 + 52,75; novembro: 19 noites − 2 = 17 × 10 = 170 + 46,25 |

## 7. Usuários e acesso

- **Login obrigatório**; toda ação registra **quem fez e quando**.
- **Aba Usuários (feita e testada em 28/11/2026):** o administrador cria cada acesso com nome, login
  (`weslley` ou e-mail), **senha provisória** e as **telas liberadas** (caixinhas + atalhos Portaria, Aprovador,
  Oficina, Financeiro, Tudo) e **"pode ver valores"**. No 1º acesso a pessoa cria a própria senha.
  Senha esquecida = **Redefinir senha** (mesmo usuário, mesmo histórico). Saiu da empresa = **Desativar**
  (bloqueia o login; nada é apagado). Não existe "apagar usuário".
- Menu mostra só as telas liberadas; páginas e botões bloqueiam quem não tem a tela.
- Sem "ver valores": a ficha do veículo esconde diárias e valores de orçamento.
- O servidor usa a **chave secreta** do Supabase (`SUPABASE_SECRET_KEY`, só no `.env.local` e na Vercel — nunca
  `NEXT_PUBLIC`, nunca no GitHub).
- Limitação conhecida: as regras do banco (RLS) ainda liberam tudo para qualquer usuário logado; o bloqueio por
  tela é feito pelo painel. Endurecer no banco depois, se necessário.

---

## 8. Ordem de construção

1. [x] Base: Next.js + GitHub + Vercel.
2. [x] Regras levantadas (esta página).
3. [x] Layout (tema escuro, logo, menu, celular) + login + banco Supabase. Variáveis do Supabase configuradas na Vercel (Production e Preview).
4. [x] Entradas + Aprovação.
5. [x] Veículos: ficha por placa, histórico, registrar saída e alterar diária.
6. [x] Orçamentos + Oficina + PDF.
7. [x] Financeiro: cálculo de diárias + fechamento mensal em Excel (um fechamento por mês com todas as placas;
   cada mês cobra só os próprios dias; "gerado" pode ser refeito, "enviado" fica travado no banco).
8. [x] Dashboard.
9. [x] Programações (28/11), Usuários (28/11), Relatórios (29/11), Configurações (29/11/2026).
10. [ ] Teste com a equipe no celular, ajustes, backup.

Cada etapa: construir → usuário testa → ajustar → publicar com autorização.

## 9. Início do uso real: inventário (informado em 28/11/2026)

- Hoje há **pouco mais de 500 carros no pátio**, já com diária correndo e valores definidos; as **datas de entrada são conhecidas**.
- No fim da construção, o usuário fará um **inventário no dia** para cadastrar **todos** os carros.
- ~~Decisão (28/11/2026): cadastro manual~~ → **mudou em 29/11/2026: importação por planilha.**
  O usuário conta os carros a partir de 30/11/2026 e preenche `inventario/inventario-guinas-park.xlsx`
  (pasta fora do GitHub, no `.gitignore`). Abas: **Veiculos** (placa, categoria, data de entrada original, hora,
  diária, avaria, observações) e **Orcamentos abertos** (uma linha por item; mesmo Nº = mesmo orçamento; situação
  Aberto / Em oficina / Concluído). Coluna "Conferência" avisa placa repetida, dado faltando e placa fora do inventário.
  Linha 4 = exemplo (ignorar). Quando ele enviar: gerar um **SQL de importação** para ele revisar e rodar no SQL Editor
  (veículo + estadia já aprovada "no_patio" com entrada original + diária vigente desde a entrada; orçamentos com itens
  e situação/datas). Normalizar placa (maiúsculas, sem traço) e conferir duplicadas antes.
- **Cronograma (28/11/2026):** **dezembro/2026** = todos os testes possíveis + cadastro de todos os veículos
  (inventário); **janeiro/2027 no máximo** = operação 100% pelo sistema.
- Proposta de fechamento: o de **dezembro** (enviado na 1ª semana de janeiro) é gerado pelo sistema **em paralelo**
  com o processo antigo, para comparar os valores; o primeiro fechamento **oficial** pelo sistema é o de **janeiro**.
- ⚠️ Depois que o inventário real começar, **não usar mais** `zerar_dados_operacionais.sql`; testes só com placas `TST`
  e `limpar_placas_teste.sql`.

## 10. Próximo desenvolvimento (informado em 29/11/2026)

- **Emissão de notas fiscais** depois do orçamento aprovado pelo pagador (manutenção). Antes de construir: confirmar
  com a contabilidade NF-e x NFS-e, município/prefeitura, regime tributário, certificado digital (só no servidor)
  e se a emissão será por API de terceiro (ex.: emissores) ou manual com os dados prontos.
- **Modelo 1 analisado (29/11/2026): NFS-e da Prefeitura de São Paulo** (com Identificador Nacional e página de IBS/CBS).
  Prestador emitente: a empresa do CNPJ 28.771.680/0001-66 (razão social "Futshow Quadras Society"). Tomador: Stellantis Locadora (BH-MG).
  Código do serviço 07471 (conserto/manutenção/pintura de veículos), ISS 5%; IBS 0,10% e CBS 0,90% sobre a base sem o ISS.
  Discriminação = "OS - <nº da OS do cliente>", "VEÍCULO <placa>", linhas "item · descrição · valor" e os dados bancários.
  **Falta no painel:** guardar o **nº da OS do cliente** no orçamento (aparece na nota).
  **Conferir com a contabilidade:** a nota traz NBS 106043000 ("serviços de estacionamento") e local de prestação
  Belo Horizonte, enquanto o serviço é de manutenção feito em São Paulo.
- **Modelos 2 e 3 analisados (29/11/2026): NF-e de produto (DANFE modelo 55, série 1, SEFAZ-SP)**.
  Emitente: **outro CNPJ**, GuinasPark Estacionamentos, Comércio e Serviços Ltda (31.553.156/0001-23, IE 119997289115),
  Simples Nacional (CSOSN 0400, sem destaque de ICMS/IPI). Destinatário: Usecar Locadora (BH-MG, com IE).
  Natureza "Venda", CFOP 6102 (venda interestadual), sem transporte, 1 duplicata com vencimento em 30 dias.
  Itens com código do produto, NCM, unidade (L/UN), quantidade x valor unitário. Exemplos: combustível (OC 233357);
  filtro de óleo, óleo do motor 4 L, filtro de ar do motor e filtro do ar-condicionado (OS 911440).
  O nº da **OC/OS do cliente** vai em "Informações complementares"; a placa não aparece na nota.
  **Consequência para o painel:** um orçamento pode gerar **duas notas** (peças/combustível → NF-e pela GuinasPark;
  mão de obra → NFS-e pela Futshow), cada CNPJ com seu certificado. Falta no painel: cadastro de produtos
  (código, NCM, unidade), quantidade x valor unitário nos itens, cadastro do pagador (CNPJ, IE, endereço) e o nº OC/OS.
  **Conferir com a contabilidade:** NCM do óleo do motor (84133030 é bomba; óleo lubrificante costuma ser 2710.19.32),
  NCM do filtro de cabine (84213100 é filtro de ar de motor) e se a venda de combustível precisa de tratamento próprio.
  O usuário ainda vai enviar o orçamento que gerou cada nota.
- **Anotações do usuário (02/12/2026) — programação da NF de serviço:**
  - Emissão com **certificado digital A1** (e-mail GuinasPark).
  - Serviços **Ticket Log** são faturados pela **Futshow**, em **Nota Fiscal Paulistana** (NFS-e de São Paulo), **versão 2** do layout.
  - ~~Tomador Ticket Log~~ — **corrigido pela NFS-e 5853 (02/12/2026):** na nota do Ticket, **tomador = Stellantis Locadora**
    (CNPJ 17.464.972/0002-10, Betim/MG, com e-mail) e **destinatário/adquirente = cópia do tomador**. Discriminação:
    "Ordem de Serviço: X", 2 linhas em branco, "Placa:Y", 1 linha em branco, serviços sem valor. Código 07412 para lavagem.
    CCM da Futshow: 5.817.371-4; razão social FUTSHOW QUADRAS SOCIETY EIRELI. Impostos da nota batem com o cálculo do painel.
  - **Código do serviço:** de acordo com o serviço feito.
  - **Discriminação:** "OS", "placa" e a descrição do serviço.
  - **IBS e CBS** informados (reforma tributária).
  - **Código de classificação tributária:** 000001 · **Indicador de operação:** 030104 (anotado "30104") · **NBS:** 106043000.

- **Etapa 1 da nota (feita em 02/12/2026):** Configurações → Nota fiscal (prestador, CCM, ISS/IBS/CBS, NBS, classificação,
  indicador de operação, texto final da discriminação) e lista de **códigos de serviço** (o usuário cadastra; 07471 já vem).
  No orçamento, botão **"Nota fiscal (dados e prévia)"**: código do serviço, **tomador** e **destinatário** (este é pedido
  quando o cliente é Stellantis Ticket; o painel sugere os últimos dados usados para o mesmo cliente; CEP busca o endereço).
  **Prévia** com o que falta, impostos calculados (ISS sobre o valor; IBS/CBS sobre o valor sem o ISS) e botões de copiar.
  Próximas etapas: teste no ambiente de homologação da Prefeitura com o certificado A1 (guardado só no servidor) e emissão automática.

- **Teste de emissão (programado em 03/12/2026):** em Orçamento → Nota fiscal, o
  **administrador** tem o botão "Testar emissão". Usa só a operação `TesteEnvioLoteRPS` da Prefeitura, que confere tudo e
  **não gera nota**; a emissão de verdade ainda não existe no código.
  - Regras: manual do web service 3.3.6 e esquemas v02-5 (baixados do site da Prefeitura). Endereço: nfews.prefeitura.sp.gov.br.
  - `lib/nfse.ts` monta e assina o XML; `lib/certificado.ts` abre o .pfx; `lib/nfse-servidor.ts` fala com a Prefeitura.
  - O certificado A1 da Futshow fica **só** nas variáveis do Vercel `NFSE_CERTIFICADO` (arquivo .pfx em base64) e
    `NFSE_CERTIFICADO_SENHA`, marcadas como "Sensitive". Nunca no código, no banco, no chat ou no GitHub.
  - Até 50 notas por envio. Conferir no teste: PIS/COFINS/CSLL zerados e "uso ou consumo pessoal" (hoje sempre "não").
  - **03/12/2026: a Prefeitura ACEITOU a nota no teste**, com o certificado real (dados da NFS-e 5853, layout 2), sem erros; só o
    alerta geral 1651 (prazo do IBS/CBS). Foi pelo notebook do responsável, com o certificado instalado no Windows
    (`inventario/testar-nota.txt`), porque a exportação está bloqueada e ninguém tem a senha do .pfx. O A1 vale até 27/05/2027.
  - Para emitir pelo site falta a senha do .pfx (alguém o instalou em 30/11/2026) ou um A1 novo.
  - Falta para emitir de verdade: numeração própria do RPS, gravar nº e código de verificação, permissão por usuário, cancelamento.
  - 08/12/2026: certificado A1 no Vercel; o teste pelo servidor foi aceito (só o alerta 1651).

- **Emissão real da NFS-e (08/12/2026):** em Orçamento → Nota fiscal, só o administrador: "Emitir nota fiscal" (com confirmação),
  "Conferir na Prefeitura" e "Cancelar esta nota". Tabela `notas_servico` (migração `20261208000000_notas_servico.sql`).
  - **Chave:** só emite com a variável do Vercel `NFSE_EMISSAO` = `ligada` (apagar a variável e fazer Redeploy desliga).
  - RPS série **PNL**, numerado pelo banco (`notas_servico_rps_seq`). **Nunca reaproveitar um número**: a Prefeitura troca a
    nota de um RPS reenviado com outros dados (alerta 217). O backup nunca faz a sequência voltar.
  - Uma nota ativa por orçamento; não emite se o orçamento já tem número de nota anotado (pode ter saído pelo site).
  - Sem resposta da Prefeitura, fica "Sem confirmação" até alguém clicar em "Conferir na Prefeitura" (consulta pelo RPS).
  - **Rodar o SQL antes de publicar** (o backup lê a tabela). Rodar `travas_por_usuario` de novo apaga as regras desta
    tabela: rodar esta migração depois dela.
  - Pedidos conferidos com os XSD oficiais; a 1ª emissão real ainda não foi feita (falta confirmar o link "Ver a nota").
  - **14/12/2026: erro 1999 "Nullable object must have a value"** em todo envio (até no teste de nota que já tinha passado).
    No mesmo dia a Prefeitura publicou esquemas **v02-9** e manual novo; o XML do painel continuava válido, mas o v02-9 trouxe
    campos opcionais novos no grupo IBSCBS (`indDoacao`, `cPaisResult`, `gPgtoVinc`, `vAjusteBC`, `comExt`, `gEstornoCred`).
    O painel passou a mandar `indDoacao` = 0 (não é doação), mas o teste continuou com 1999. O manual 3.4.2 (dez/2026) diz que
    `ValorMulta` e `ValorJuros` passam a ser ignorados (alertas 1678/1679): o painel passou a mandar os dois = 0 e também
    `PagamentoParceladoAntecipado` = 0. Se o erro voltar, suspeitar de outro campo "opcional" que a Prefeitura passou a ler.
    Como o erro continuou, a tela de nota ganhou o botão **"Diagnóstico: testar várias versões"** (só teste, não gera nota):
    manda 7 versões da mesma nota (`VARIANTES_DIAGNOSTICO` em `lib/nfse-servidor.ts`, `Ajustes` em `lib/nfse.ts`). Quando
    achar a versão aceita, deixar ela como padrão e tirar o botão.
    **15/12:** o site da Prefeitura passou a pedir o tipo do endereço do tomador (Av, Rua...). O painel passou a mandar
    `TipoLogradouro` separado do nome da rua (`separarLogradouro`); falta confirmar se isso resolve o 1999.
    Última nota boa antes do erro: 5900 (11/12, 14:06).

- **Cancelar e excluir orçamento (04/12/2026):** botões próprios no orçamento. Cancelar pede o motivo e mantém no histórico.
  Excluir é só do administrador e não vale para orçamento pago ou com nota fiscal (regra no banco: função `excluir_orcamento`).

- **Programações em 3 blocos (04/12/2026):** 0 KM (verde), Seminovos (azul-claro) e Serviços / preparação (azul), como a folha
  que a equipe usava: placa, modelo, horário (ou texto, ex.: BOLSÃO), data e quem retira/serviço. A impressão traz os 3 juntos.
  O modelo fica no cadastro da placa (`veiculos.modelo`). Substitui a lista de preparo e a agenda antiga descritas acima.

- **Saídas (04/12/2026):** aba própria para quem libera os carros. Mostra as retiradas da Programação (do dia e atrasadas), avisa se
  falta serviço ou se o carro está na oficina, registra a saída (a Programação vira "Retirado") ou "Não retirou", e aceita carro sem
  programação. Permissão separada ("saidas"); a aba Programações não registra mais saída.

- **Travas por usuário (04/12/2026):** o banco obedece às telas liberadas em Usuários (antes, só as telas escondiam). Tela nova que leia ou
  grave uma tabela precisa entrar nas regras de `20261204020000_travas_por_usuario.sql`. Emergência: `supabase/testes/desfazer_travas.sql`.

- **Backup (04/12/2026):** Configurações > Backup dos dados (só administrador) baixa tudo em .json, menos as fotos. Para voltar:
  `node scripts/restaurar-backup.mjs arquivo.json` cria um .sql que devolve só as linhas que faltam.

## 11. Pendências

- Arquivo original do logo.
- Definição dos perfis de acesso.

- **Numeração sem buracos (09/12/2026):** ao excluir um orçamento, os seguintes sobem um número e o próximo novo continua a
  sequência (função `excluir_orcamento`, migração `20261209000000_numeracao_orcamentos.sql`, que também fechou os buracos antigos).
  Orçamento cancelado mantém o número. Não exclui orçamento com nota emitida pelo painel.
