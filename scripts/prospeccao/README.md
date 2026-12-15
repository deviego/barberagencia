# Prospecção de barbearias

Gera uma lista de barbearias a partir do Google Places. Não envia WhatsApp, e-mail, DM nem qualquer outro contato. Não grava no Supabase.

Não existe outra ferramenta de mapa neste repositório. O importador de clientes (`src/features/import`) lê planilha exportada de outro sistema; não busca estabelecimentos.

## O que entra na lista de cidades

Arquivo: `data/municipios.json`, montado em 15/12/2026.

| Dado | Fonte |
| --- | --- |
| Nome, UF e código | IBGE, [API de Localidades](https://servicodados.ibge.gov.br/api/v1/localidades/municipios) |
| População e área | IBGE, Censo Demográfico 2022, tabela SIDRA 4714, variáveis 93 (população residente) e 6318 (área em km²). [API](https://apisidra.ibge.gov.br/values/t/4714/n6/all/v/93,6318/p/2022) |
| Coordenada da sede | IBGE, Censo 2022, sedes municipais, SIRGAS 2000. Redistribuição [geobr_prep_data v2.0.0](https://github.com/ipea/geobr_prep_data/releases/download/v2.0.0/municipalseats_2022.parquet). Catálogo oficial: [Localidades do Brasil](https://www.ibge.gov.br/estatisticas/multidominio/condicoes-de-vida-desigualdade-e-pobreza/27385-localidades.html) |

Critério: as 27 capitais primeiro (por população), depois todo município com **100 mil habitantes ou mais** no Censo 2022. São 319 municípios. A ordem do arquivo é a ordem da coleta.

## Como rodar

A chave fica só no ambiente. O nome da variável é `GOOGLE_PLACES_API_KEY` (Places API New). Não há chave padrão no repositório.

```bash
# estimativa, sem chamar a API e sem chave
node scripts/prospeccao/cli.mjs --dry-run

# 27 capitais
GOOGLE_PLACES_API_KEY="sua-chave" node scripts/prospeccao/cli.mjs --capitais

# um estado, ou cidades (o nome ignora acento e maiúscula)
GOOGLE_PLACES_API_KEY="sua-chave" node scripts/prospeccao/cli.mjs --uf SP
GOOGLE_PLACES_API_KEY="sua-chave" node scripts/prospeccao/cli.mjs --uf SP --cities "Sorocaba,Campinas"

# Brasil inteiro: lê a estimativa e só então confirma
GOOGLE_PLACES_API_KEY="sua-chave" node scripts/prospeccao/cli.mjs --confirm
```

`PLACES_QPS` controla o ritmo (padrão: 2 chamadas por segundo). Em HTTP 429 ou 5xx a chamada espera e tenta de novo.

`--max-requests N` para no meio e deixa o checkpoint salvo. Rodar o mesmo comando de novo continua dali.

`--checar-sites` abre só agregadores (Linktree e similares), no máximo 8 segundos, para ver se o HTML aponta para um app de agendamento ou para um @ do Instagram. Site próprio já está fora da lista e não é baixado.

Saída em `scripts/prospeccao/out/` (não vai para o git):

- `qualificadas.csv` e `qualificadas.json` — só `instagram_vitrine`, ordenadas por avaliações e nota
- `brasil.csv` e `brasil.json` — tudo o que a busca achou, com o motivo, para auditar o filtro
- `por-uf/SP.csv` (e o JSON) — qualificadas daquela UF
- `resumo.json` — contagem por cidade buscada
- `places.jsonl` — dedupe por `place_id`
- `checkpoint.json` — cidades e células já concluídas

Apagar `out/` recomeça do zero.

## Busca

Para cada cidade: Text Search (New), texto `barbearia`, `regionCode` BR, páginas de 20 até o teto de 60 da API. A área é um retângulo em volta da sede (`locationRestriction`), não um viés solto.

Cidade pequena: um retângulo. Cidade grande: grade de quadrados de 8 km para o teto de 60 não esconder barbearias. Se uma célula volta 60 resultados, ela é dividida em quatro até um quadrado de cerca de 2 km de lado.

O raio não é um limite oficial do IBGE. Município denso (400 hab/km² ou mais) cobre a extensão do município, com teto de 40 km. Município extenso e pouco denso cobre a sede, não o território rural inteiro. Lugar na divisa pode aparecer na cidade vizinha; o `place_id` entra uma vez só. Cidade e UF vêm do endereço da listagem quando a API manda.

## Filtro

O campo `qualification_reason` diz o veredito. A lista de trabalho é quem fica com `instagram_vitrine`.

Entra como `instagram_vitrine`:

- a listagem não tem website (`instagram_vitrine:sem_site`)
- o website é `instagram.com` ou `instagr.am` (`instagram_vitrine:@handle`, ou `instagram_vitrine:instagram` quando o link é de post e não dá para ler o @)

O @ sai do caminho da URL (`instagram.com/nome`). Links de post, reel ou explore não viram @.

Sai da lista de qualificadas:

- domínio próprio (`descartada:site:exemplo.com.br`), com ou sem widget de agenda
- app ou site de agendamento (`descartada:app:…`): Booksy, Trinks, AppBarber, Avec, Agendapro, Simples Agenda, BestBarbers, Cash Barber, OneBeleza, Salao99, Agendor, Fresha, Belasis — inclusive subdomínio
- outra rede no lugar do site (`descartada:rede_social:…`): Facebook, WhatsApp, TikTok, YouTube, Telegram
- agregador (`descartada:agregador:linktr.ee` e equivalentes). Com `--checar-sites`, vira `instagram_vitrine` se o HTML só aponta para o Instagram, ou `descartada:app` / `descartada:site` se aponta para agenda ou domínio próprio
- estabelecimento fechado em definitivo (`descartada:fechada`)

A ordenação (avaliações, depois nota) é um proxy de barbearia movimentada. Não é uma nota de qualidade da Barber Agência.

## Custo

A máscara pede telefone, nota, quantidade de avaliações e website. Isso cai no SKU **Places API Text Search Enterprise** (`E967-44BC-B44D`): US$ 35 por 1.000 chamadas na faixa até 100.000/mês, com 1.000 chamadas grátis por mês. Tabela conferida em 10/12/2026: [Google Maps Platform pricing](https://developers.google.com/maps/billing-and-pricing/pricing).

O comando imprime o intervalo antes de buscar. O número de baixo é uma chamada por célula; o de cima é três páginas. Célula saturada que se divide gasta chamadas além desse intervalo. A leva dos 319 municípios só começa com `--confirm`.

Dados de lugares são do Google e devem manter a atribuição ao Google. O `place_id` fica no acervo para não repetir estabelecimento. A [política de cache do Places](https://developers.google.com/maps/documentation/places/web-service/policies) limita o prazo de vários campos; este acervo é a lista de prospecção pedida para não buscar o mesmo lugar de novo.

## Testes

```bash
node --test scripts/prospeccao/test/pipeline.test.mjs
```

Os testes usam lugares fictícios (`fixture-…`). Eles não são uma leva real.
