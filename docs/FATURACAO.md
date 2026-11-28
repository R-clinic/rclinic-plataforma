# Programa de faturação — comparação (Vendus, InvoiceXpress, Moloni)

Preparado a 2026-11-26 para o Rodrigo decidir **com o contabilista**. A plataforma não emite
faturas: liga-se a um programa **certificado pela AT** (ver decisões em `CLAUDE.md`). Os três
são certificados e tratam de ATCUD, código QR e SAF-T.

> Preços **sem IVA**, tirados das páginas oficiais e de comparadores de 2026. Mudam muitas
> vezes (há campanhas de Black Friday até 30/11): **confirmar no site antes de assinar**.

## O que a plataforma precisa do programa

1. **API** (ligação automática) para criar a fatura-recibo quando a sessão é paga, e notas de
   crédito quando há devolução.
2. Descarregar o **PDF** (para enviar por email e mostrar no portal do cliente).
3. Várias pessoas da equipa a emitir (receção + administrador).
4. Volume: ~500 clientes ativos e **mais de 700 faturas por mês** (dado do Rodrigo,
   2026-11-26), ou seja, ~8 500 por ano, mais as notas de crédito.

## Comparação

|                        | **Vendus** (Cegid)                                          | **InvoiceXpress**                                       | **Moloni**                             |
| ---------------------- | ----------------------------------------------------------- | ------------------------------------------------------- | -------------------------------------- |
| Plano necessário       | **Flex** (o Base não tem API)                               | Qualquer um (API em todos)                              | **Flex** (o Base não tem API)          |
| Preço (pago ao ano)    | Flex ≈ 10,83 €/mês · Pro ≈ 15,83 €/mês                      | Por nº de documentos: X100 ≈ 20 €/mês · X500 ≈ 24 €/mês | Flex ≈ 10,90 €/mês · Pro ≈ 15,90 €/mês |
| Preço (pago ao mês)    | Flex ≈ 17 € · Pro ≈ 22 €                                    | ligeiramente mais alto                                  | Flex ≈ 21 € · Pro ≈ 26 € (comparador)  |
| Utilizadores           | conforme plano                                              | conforme plano                                          | +1 €/mês por utilizador extra          |
| API — criar documentos | Sim (v1.0)                                                  | Sim, bem documentada (fatura, fatura-recibo, NC…)       | Sim (OAuth 2.0)                        |
| API — PDF              | Sim                                                         | Sim                                                     | Sim                                    |
| API — enviar por email | Não confirmado (a plataforma pode enviar o PDF ela própria) | Sim                                                     | A confirmar                            |
| Conta de testes        | Experimentação grátis                                       | Experimentação grátis                                   | 30 dias grátis + conta de demonstração |
| Continuidade           | **É o que a clínica já usa (através do Zappy)**             | Programa novo                                           | Programa novo                          |

## Pontos a pesar

- **Vendus**: a grande vantagem é a **continuidade**: as faturas antigas, as séries e os
  clientes ficam no mesmo sítio e o contabilista já o conhece. Mas só serve se a conta for
  **da Rclinic** e não do Zappy (pergunta já feita ao Zappy, ainda sem resposta). Se a conta for
  do Zappy, abrir uma conta Vendus nova não tem esta vantagem.
- **InvoiceXpress**: a API mais completa e mais bem documentada (inclui envio por email), mas
  **cobra por número de documentos**. Com mais de 700 por mês, o plano de 500 (X500) não chega
  e os planos maiores (acima de 1500 são por orçamento) ficam mais caros → **fora de questão**.
- **Moloni**: preço parecido com o Vendus, programa português muito usado, conta de
  demonstração para testar a ligação sem emitir faturas reais.

## Recomendação (provisória)

**Atualização 2026-11-26: o Zappy não dá informação sobre a conta Vendus.** Por isso:

1. **Opção por omissão: Moloni Flex** — começar do zero num programa da própria Rclinic,
   sem depender do Zappy.
2. **Só se a Cegid Vendus confirmar diretamente** (contactada pelo Rodrigo, com o NIF da
   empresa) que existe uma conta em nome da Rclinic e que a pode usar sem o Zappy → ponderar
   ficar no **Vendus Flex**.
3. **InvoiceXpress** sai da lista: cobra por documento e a clínica passa as 700 faturas/mês.

Em qualquer dos casos, as **faturas já emitidas** pelo Zappy/Vendus continuam a ser da
Rclinic: perguntar ao contabilista como as guardar e consultar (dúvida n.º 19).

Antes de assinar, confirmar por escrito com o Vendus e o Moloni que o plano Flex **não tem
limite de documentos por mês** nem de pedidos pela API para este volume.

Em qualquer caso, antes de decidir: abrir contas de teste e eu faço a ligação de experiência
(criar fatura-recibo, nota de crédito e PDF) **sem documentos reais**.

## Respostas do Rodrigo (2026-11-26)

- **IVA**: todos os serviços atuais, **incluindo o Pilates**, são faturados **isentos** (serviços
  de saúde). A plataforma deixa configurar IVA por serviço para serviços novos.
  Falta: o **motivo de isenção exato** (código e texto que aparecem na fatura) — pedir ao
  contabilista (dúvida n.º 1).
- **IVA por artigo, como no Zappy**: cada artigo (serviço, pack, mensalidade, produto) tem a
  sua configuração — **isento + motivo de isenção** ou **taxa de IVA** — escolhida na ficha do
  artigo. Artigos novos começam como isentos com o motivo habitual da clínica. A lista de
  taxas e motivos vem do programa de faturação (não é escrita à mão na plataforma).
- **Documento**: sempre **fatura-recibo (FR)**, com opção de **enviar por email**.
- **Mudança de programa**: **nunca a meio do ano** → a mudança faz-se em **janeiro**.

## Packs e mensalidades — proposta (confirmar com o contabilista)

Como a regra é "sempre fatura-recibo", a proposta mais simples é:

| Situação                                   | Documento                                                                                     |
| ------------------------------------------ | --------------------------------------------------------------------------------------------- |
| Pack pago de uma vez (ex.: 10 sessões)     | **1 FR no dia do pagamento**, pelo valor pago (ex.: "Pack 10 sessões de fisioterapia").       |
| Pack pago em prestações                    | **1 FR por cada pagamento**, pelo valor de cada prestação.                                    |
| Mensalidade de Pilates                     | **1 FR por mês, no dia em que é paga** (ex.: "Mensalidade Pilates 2×/semana — janeiro 2027"). |
| Sessões gastas do pack / aulas do mês      | **Nenhum documento novo**: a plataforma só desconta créditos (livro de créditos).             |
| Devolução (pack cancelado, sessões a mais) | **Nota de crédito** pelo valor devolvido, ligada à FR original.                               |

Ou seja: **a fatura acompanha o dinheiro** (pagou → FR), e o que o cliente usa depois é
controlado pela plataforma. Fica à espera da confirmação do contabilista (dúvida n.º 20).

## Decisão (2026-11-28, com o contabilista)

- Programa: **Moloni Flex**, a partir de **janeiro** (nunca a meio do ano).
- Todos os serviços, incluindo o Pilates, **isentos pelo Artigo 9.º do CIVA** (IVA configurável por artigo).
- Packs e mensalidades: **fatura-recibo no dia do pagamento**; nada quando as sessões são usadas;
  nota de crédito nas devoluções.
- Acerto anual do Pilates: fatura-recibo no dia em que é pago, isento pelo Artigo 9.º.

## Ainda para o contabilista

- Motivo/código de isenção de IVA a usar (dúvida n.º 1).
- Confirmar a proposta dos packs e mensalidades acima (dúvida n.º 20).
- Faturas antigas do Zappy/Vendus: como as guardar e consultar depois da mudança em janeiro
  (dúvida n.º 19).

## Fontes

- Vendus: [planos e preços](https://www.vendus.pt/planos-precos/) ·
  [API](https://www.vendus.pt/ajuda/implementar-api-vendus/) ·
  [comparação 2026](https://sitesmaisuteis.pt/software-de-faturacao-precos/)
- InvoiceXpress: [planos e preços](https://invoicexpress.com/planos-precos/) ·
  [perguntas frequentes (planos)](https://invoicexpress.com/faqs/ix/planos-precos/) ·
  [preços (EN)](https://invoicexpress.com/en/pricing/) ·
  [documentação da API](https://docs.invoicexpress.com/invoices)
- Moloni: [planos](https://www.moloni.pt/planos/) ·
  [preços 2026](https://sitesmaisuteis.pt/moloni-precos/) ·
  [API para programadores](https://www.moloni.pt/dev/settings/deductions/insert)
