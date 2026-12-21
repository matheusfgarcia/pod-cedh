# Pod cEDH

Cópia do código do ChatGPT Sites (9729edb). O site publicado continua independente deste repositório.

## Testes locais
Com Node.js 24 e uma shell POSIX, execute na raiz:

```sh
sh build.sh
node test.mjs
node test-history.mjs
```

O build gera dist/server/index.js. O ponto de entrada é worker/index.js. Os testes locais não validam a autenticação nem a gravação em produção.

## Antes de publicar
- Substitua example-project em ui.html, worker/index.js e backend/backfill.sql e sb_publishable_REPLACE_ME nos dois primeiros ficheiros pela configuração pública do Supabase. Use um projeto de testes para ensaios que escrevam dados. O esquema principal é pod. As migrações drizzle pertencem à D1.
- Reveja backend/index.ts, as origens CORS e os URLs permitidos no Supabase Auth antes de mudar de domínio. Mantenha a origem atual durante a transição.
- Configure os nomes de .env.example no ambiente das funções. Nunca envie chaves privadas ao navegador.
- Não execute os ficheiros SQL em bloco na base ativa. Confirme as funções já instaladas e a ordem das dependências.
- Confira os dados novamente antes da transição e mantenha cópias privadas fora do Git. A pasta dist é gerada localmente.
- O UUID nulo nos três ficheiros backend/admin*.sql substitui o identificador privado do administrador. Configure-o em ambiente privado antes de aplicar esses scripts.
- A configuração de alojamento omite o identificador original do ChatGPT Sites. Este repositório não inclui os dados de produção nem o histórico Git do Sites.
O catálogo privado verified.json fica fora do Git. Sem esse ficheiro, o build usa uma lista vazia de decks verificados.
