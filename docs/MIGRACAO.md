# Migração a partir do Zappy (Fase 7)

## Estado

- **Parte 1 feita (2026-12-17): lista de clientes.** Definições → Importar do Zappy
  (`/definicoes/importar`, só o administrador, permissão `clients.import`). O ficheiro
  (.xlsx ou .csv) é lido **no navegador** e nunca é enviado nem guardado; só seguem as fichas
  validadas, aos bocados de 500 (`clients_import`). Antes de importar mostra o resumo, os
  campos inválidos (ficam vazios), as linhas sem nome (não entram) e os possíveis
  repetidos (entram todos; juntam-se com «Juntar fichas»). N.º do Zappy repetido é saltado,
  por isso repetir a importação não cria fichas a dobrar. «Última Marcação (dias)» vira
  `clients.legacy_last_visit` (conta para Ativo/Perdido na lista).
- **Dados reais só em produção** (Pro), nunca no staging: no staging experimenta-se com um
  ficheiro fictício com as mesmas colunas.
- Por fazer: marcações futuras, packs/saldos, dívidas e fichas de tratamento (precisam das
  exportações correspondentes do Zappy).

## Situação

- Programa atual: **Zappy** (agenda + faturação via Vendus, acesso só pelo Zappy).
- Mais de 3000 fichas de cliente, cerca de 500 ativas.
- O Zappy permite exportar a lista de clientes ("Clientes → exportar").

## Colunas visíveis na lista de clientes do Zappy

Tiradas de uma captura de ecrã da lista "Todos os Clientes" (2026-11-25). O ficheiro
exportado pode ter mais colunas (ex.: NIF, que aparece na pesquisa) — confirmar com a
primeira linha do ficheiro exportado, **sem dados de clientes**.

| Coluna Zappy            | Destino na plataforma                                  | Notas                                                |
| ----------------------- | ------------------------------------------------------ | ---------------------------------------------------- |
| Nº                      | `clients.legacy_ref` (referência antiga)               | Para a receção encontrar fichas pelo número antigo.  |
| Nome                    | `clients.full_name`                                    |                                                      |
| Email                   | `clients.email`                                        | Minúsculas, sem espaços; detetar duplicados.         |
| Telemóvel               | `clients.phone` (E.164)                                | Normalizar com `normalizePhone`; detetar duplicados. |
| Aniv.                   | `clients.birth_date`                                   | Confirmar formato (pode vir só dia/mês).             |
| App                     | não migrar                                             | Indica uso da app do Zappy.                          |
| Idade                   | não migrar (calcula-se da data de nascimento)          |                                                      |
| Última Marcação (dias)  | `clients.legacy_last_visit` (dia da exportação − dias) | Conta para Ativo/Perdido (6 meses) na lista.         |
| Próxima Marcação (dias) | usar para identificar marcações futuras a migrar       |                                                      |
| Segmento                | não migrar por agora                                   | A confirmar o que significa.                         |

## A pedir ao Rodrigo / ao Zappy

- [ ] Primeira linha (cabeçalhos) do ficheiro de **clientes** exportado.
- [ ] Se possível, cabeçalhos das exportações de **marcações**, **pacotes/créditos** e **faturas**.
- [ ] Resposta do suporte Zappy sobre a conta Vendus (titularidade, continuidade, exportação
      de PDF e SAF-T).

## Fichas de tratamento (clínicas) do Zappy

O Rodrigo só troca de sistema quando a plataforma estiver 100% funcional, por isso as
**fichas de tratamento** guardadas no Zappy também têm de vir. A confirmar com o suporte do Zappy:

- [ ] Se é possível exportar as fichas de tratamento/anamneses (formato: PDF, CSV, outro).
- [ ] Se inclui anexos (imagens, PDF).
- [ ] Como fica a ligação de cada ficha ao cliente (n.º de cliente).

Se não houver exportação estruturada, plano B: importar os PDF de cada ficha como anexo
clínico do cliente (só visível à equipa que acompanha).

## Regras da migração

- Importar primeiro para o **staging** com uma cópia, validar contagens e duplicados, e só
  depois para produção.
- O ficheiro exportado **nunca** vai para o GitHub nem para o chat.
- Fichas com o mesmo telemóvel/email: juntar numa só (lista de revisão para a receção).
- Saldos de créditos/pacotes: entram no `credit_ledger` como "saldo inicial migrado",
  com referência ao Zappy.
