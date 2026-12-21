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

## Vercel

O build usa SUPABASE_URL e SUPABASE_PUBLISHABLE_KEY do ambiente de produção, sem edições manuais nos ficheiros do frontend. Só a chave publicável pode ser usada aqui. Mantenha as credenciais TopDeck e de serviço nas funções Supabase. Execute sh build.sh e node export.mjs para gerar public/. O diretório api/ fornece as rotas dinâmicas. Configure o domínio em Supabase Auth e registe a origem de retorno no TopDeck antes de alterar o callback existente.

## Testes na Vercel

A branch staging usa Vercel Preview. Abra a prévia com uma conta autorizada na Vercel. A página inicial mostra o perfil de teste com 48 partidas sintéticas. Abra History e Profile para comparar os dados. Não há persistência, autenticação ou sincronização com a base real. As duas APIs devolvem 403 neste ambiente.

Para validar localmente, execute sh build.sh, depois VERCEL_ENV=preview node export.mjs e VERCEL_ENV=preview node test-preview.mjs. A produção acompanha main. Reveja e teste as alterações antes de as integrar.

## Verificar uma exportação privada

Execute `python3 scripts/check_backup.py /caminho/privado/backup.zip` na raiz do repositório. O ficheiro fica fora do Git. A ferramenta lê pod.json, columns.json e D1.json, confere identificadores e relações essenciais e restaura a D1 em memória com as migrações locais. Não utiliza credenciais nem envia registos. O teste não garante que o ficheiro seja recente ou que contenha todas as linhas da origem. A recuperação completa do PostgreSQL, das políticas e das contas Auth deve ser ensaiada separadamente.
