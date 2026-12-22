# Pod cEDH · Roadmap

A produção em [podcedh.vercel.app](https://podcedh.vercel.app) acompanha main. O [ambiente de teste](https://podcedhteste.vercel.app) acompanha staging e usa 48 partidas fictícias. Uma funcionalidade em teste só passa para main após validação e aprovação. Criar uma branch e um PR por funcionalidade. Manter as branches para histórico.

## 1 · Preservação dos dados

- Concluído — recuperação do código e exportação privada das tabelas D1 e pod.
- Verificado — reposição D1 em memória e conferência da estrutura e relações essenciais da exportação pod com scripts/check_backup.py.
- Pendente — agendar backups privados e testar a restauração PostgreSQL isolada. A exportação das linhas não inclui toda a configuração de autenticação.

## 2 · Infraestrutura

- Produção — GitHub, Vercel, Supabase e login Google no domínio sem hífen.
- Em teste — prévias Vercel isoladas, sem gravações ou acesso à base de produção.
- Em teste — partidas fictícias adicionais guardadas neste navegador. O histórico pode ser reposto sem apagar o torneio.
- Em teste — cópia local anterior e recuperação do histórico de treino em History. Dados ilegíveis bloqueiam novas gravações até revisão.
- Pendente — base de testes partilhada entre dispositivos com contas fictícias e credenciais próprias.

## 3 · Estatísticas
- Em teste — painel pessoal de torneios, Top 4 e conversão sobre cortes conhecidos. Rodadas eliminatórias importadas ou confirmação local.
- Em teste — Sessions → Session recap com prévia e PNG privado de resultados, dez jogos recentes e até três comandantes.
- Em teste — My Sessions permite criar, renomear, separar, unir e desagrupar partidas privadas.
- Em teste — perfil e comandantes com destaque para win rate, número de partidas e W/D/L. Pontos de torneio recolhidos no resumo.
- Em teste — sugestão de sessão ao entrar após 3 h de inatividade. Agrupa 2 ou mais jogos casuais consecutivos separados por até 3 h, inclusive após meia-noite. A recusa é privada por partida.
- Em teste — QR na aba Table, remoção pelo anfitrião antes do início e simulação local. Aplicar backend/room.sql e validar backend/test.sql em base isolada antes do lançamento.
- Em teste — mesa manual de 3 ou 4 jogadores. Aplicar backend/three-seats.sql antes do lançamento.
- Em teste — pontos do perfil apenas em partidas TopDeck. Aplicar backend/profile-period.sql para perfis de terceiros antes do lançamento.
- Em teste — resumo pós-partida no histórico, com taxa de vitória anterior e atual por commander e posição.
- Em teste — retrospectiva mensal pessoal com pontos, decks mais usados e diferença na taxa de vitória entre meses consecutivos.
- Em teste — mapa de matchups por posição, com mínimo ajustável e ordenação por frequência ou taxa de vitória.

- Em teste — comparação entre duas listas por período, origem, posição, turnos, mulligans e commanders adversários em comum.

- Em teste — commander por posição, [matchups](https://github.com/matheusfgarcia/pod-cedh/pull/1) e [evolução por blocos de partidas](https://github.com/matheusfgarcia/pod-cedh/pull/2).
- Em teste — mãos iniciais por posição e média de mulligans.
- Em teste — mediana, distribuição e melhor turno de vitória.
- Em teste — resultados por trio adversário.
- Em teste — comparação entre jogadores em partidas partilhadas.

## 4 · Competitividade
- Em teste — Hall da Fama da comunidade com recordes partilhados por período e mínimo de jogos.
- Em teste — rivalidade mais equilibrada e últimos cinco resultados contra cada jogador.

- Em teste — temporadas trimestrais em UTC com 7 pontos por vitória e 1 por empate.
- Em teste — recordes por commander e período.
- Em teste — consistência por blocos completos de partidas.
- Em teste — três desafios por commander calculados a partir dos filtros, sem gravar distintivos públicos.
- Experiência no simulador — Elo inicial de 1500, K de 32 dividido por três por confronto, apenas vencedor contra adversários ou todos os pares em caso de empate. Não afeta qualificação. Regras oficiais por aprovar.

## 5 · Integrações

- Em revisão — perfis estatísticos TopDeck sem conta, pesquisa e redirecionamento após vínculo verificado. Requer backend/stat-profiles.sql em ambiente isolado. Validar com psql -X -v ON_ERROR_STOP=1 -f backend/test-stat-profiles.sql numa base PostgreSQL vazia e descartável.

- Pendente — registar o retorno OAuth do TopDeck para a Vercel e testar antes de retirar o retorno antigo. Validar a sincronização com uma conta TopDeck de teste.
- Em teste — interromper lotes incompletos, preservar a fila e retomar a partir do último intervalo confirmado.
- Em teste — histórico de versões por lista com resultados e data da última partida.
- Em teste — verificação local de até 20 links do Moxfield, com deteção de duplicados.

## 6 · Torneios
- Em teste — exportação e reposição local de simulações em JSON. Os resultados são validados antes de substituir a simulação ativa.

- Simulador em teste — criação e inscrições locais de 4 a 64 jogadores fictícios em múltiplos de quatro.
- Em teste — emparelhamento, rotação de lugares, rondas e resultados.
- Em teste — classificação simulada com 7 pontos por vitória, 1 por empate e desempate por vitórias e ordem de inscrição.
- Em teste — mesa final dos quatro primeiros, repetição após empate e registo do campeão. Confirmar o regulamento antes de jogos oficiais.

## 7 · Experiência móvel
- Em teste — fechar diálogos com clique ou toque externo, preservando gestos iniciados no conteúdo.
- Em teste — iniciais e cor do avatar local, intervalo de inatividade e opção de desligar sugestões.
- Em teste — menu suspenso com iniciais, lupa e ações compactas.
- Em teste — filtro compacto All, Tournament e Casual no perfil, histórico, Pod Pulse e comparação de listas.
- Em teste — Hall da Fama em uma coluna no celular, com nomes separados dos resultados.
- Em teste — menu pessoal e Settings com aba inicial do perfil por dispositivo.

- Em teste — perfil móvel com resumo, posições e decks em separadores, indicadores em duas colunas e rótulos por célula.

- Em teste — painéis móveis, tabelas com deslocamento e alvos de toque maiores.
- Em teste — recuperação da interface dos atalhos sem rede. A sincronização de partidas exige ligação.
- Em teste — botão de instalação e instruções para iOS, Android e computador.
- Em teste — alerta local opcional de sincronização concluída com a aplicação aberta. Validar permissões e entrega num dispositivo real.

## Próximo lote local sobre o PR 61

- Torneios — pesquisa por evento ou commander, filtros de Top 4, cut e dados em falta. Resumo da seleção com W/D/L, win rate, melhor posição e títulos oficiais.
- Admin — pesquisa por nome ou handle nas importações e pedidos, filtros por estado e jogos ignorados. Revisão de membros com nomes semelhantes, sem alterações automáticas.
- Pendente — conferir os filtros a 320 e 390 px, inclusive após alterar o resultado de cut. Validar também o SQL do PR 61 antes de integrar.

## Lote social local

- Perfis sem conta só aparecem por nome na pesquisa. A listagem completa permanece restrita à administração.
- Follow e unfollow com total de seguidores. Visitas por membro e dia UTC, excluindo o próprio. O vínculo verificado herda a atividade do perfil estatístico.
- Sino com notificações de novos seguidores e partidas adicionadas por terceiros. Abrir ou marcar como lida remove a notificação. A recusa continua disponível na partida e no histórico.
- Recusa em transação conserva a mesa, o lugar, o nome e o resultado. O bloqueio usa o ID da partida e, quando disponíveis, evento, ronda e mesa TopDeck.
- Antes de integrar, executar backend/test-player-activity.sql com psql em cluster local descartável vazio, separado do teste de perfis. Validar também em staging isolado com dois utilizadores fictícios, recusa, reimportação e navegação móvel. Requer backend/stat-profiles.sql atualizado e backend/player-activity.sql. Sem migração em produção.

## Verificação

Executar sh build.sh, node test.mjs, node test-history.mjs, VERCEL_ENV=preview node export.mjs e VERCEL_ENV=preview node test-preview.mjs. Verificar a prévia da branch e a publicação de staging após o merge. Manter backups, credenciais e dados pessoais fora do repositório.
