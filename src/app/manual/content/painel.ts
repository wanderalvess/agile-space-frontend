import type { ManualBlock } from './types';

export const PAINEL_CONTENT: ManualBlock[] = [
  {
    kind: 'idea',
    text: 'A página da squad reúne, em abas, o que a squad precisa ver durante a sprint: o resumo, o quadro do Jira, o cronograma, as métricas e os painéis por papel. Tudo vem do Jira da squad, sincronizado pelo portal.',
  },
  { kind: 'h2', text: 'As abas da squad' },
  {
    kind: 'step',
    title: 'Resumo',
    text: 'A sprint atual com o progresso, os itens parados e atrasados, a próxima cerimônia, o time e os últimos movimentos.',
  },
  {
    kind: 'step',
    title: 'Quadro',
    text: 'O quadro Scrum do Jira da squad, com filtros rápidos e raias. O que a liderança ajusta no quadro (filtros, raias e limites de WIP) vale para a squad toda.',
  },
  {
    kind: 'step',
    title: 'Cronograma',
    text: 'A linha do tempo da sprint, por história ou por pessoa, com as fases do trabalho. Veja a seção abaixo.',
  },
  {
    kind: 'step',
    title: 'Métricas',
    text: 'Perguntas em grupos: **Sprint** (vai fechar?, o que mudou, o que está fora do normal), **Pessoas** (cada pessoa, cada papel, o que está comigo), **Entrega e previsibilidade**, **Qualidade**, **Épico e versão** e **Painéis**. A liderança vê **Como está cada pessoa?**: cada Dev e QA com horas lançadas e esperadas (até o último dia já lido do Jira; o dia de hoje não é cobrado), itens, o que resta e a carga, com filtro por papel; clique na pessoa para ver os itens dela. Os seus avisos ficam em Meu espaço › Notificações › Minhas squads; há um link em "O que está comigo?".',
  },
  {
    kind: 'step',
    title: 'Painéis',
    text: 'Um painel para cada papel, com os números que importam para ele. Veja a seção “Painéis por papel”.',
  },
  {
    kind: 'li',
    text: '**Sincronizar:** o botão busca os dados no Jira com o seu token pessoal e grava para a squad toda. **Configurar** é onde você conecta o seu Jira; o projeto e o filtro da squad são da liderança.',
  },
  {
    kind: 'li',
    text: '**Seletor de sprint:** mostra uma sprint do histórico, só para leitura. A sincronização só vale na sprint atual.',
  },
  {
    kind: 'li',
    text: '**Pessoas:** em [Squad › Pessoas](/squad/pessoas) ficam as pessoas e os papéis, que todos veem. As horas por dia e a capacidade de cada um são só da liderança, que também é quem edita.',
  },
  {
    kind: 'li',
    text: '**Avisos da squad:** em Configurações › Avisos, só para a liderança da squad, fica tudo o que a squad recebe: o Google Chat da squad, o resumo diário de horas com o botão **Enviar status agora** e o aviso automático de discrepâncias. O que chega no seu sino você escolhe em [Meu espaço › Notificações](/workspace?aba=conta&sub=notificacoes#minhas-squads). Quem mais vê o Acompanhamento fica em Pessoas › Acompanhamento; quem não é do time aparece marcado como “fora da squad”.',
  },
  {
    kind: 'li',
    text: '**Links de outra squad:** um link de aviso abre a squad do aviso. Se ela não é a squad aberta no cabeçalho, o portal troca para ela e avisa “Você está na squad…”. Se você não faz parte dela, o portal diz isso em vez de abrir outra squad.',
  },
  { kind: 'h2', text: 'Cronograma com data e hora' },
  {
    kind: 'p',
    text: 'O Cronograma lê o **Data e Hora de Início** e o **Data e Hora de Fim** das subtarefas no Jira da squad. Quem configura a squad escolhe quais campos valem em **Campos de data**, caso o Jira tenha mais de um campo com o mesmo nome.',
  },
  {
    kind: 'step',
    title: 'Com as datas preenchidas',
    text: 'As barras usam as datas e horas do Jira e o portal mostra o que está atrasado ou pode atrasar.',
  },
  {
    kind: 'step',
    title: 'Sem as datas no Jira',
    text: 'Uma faixa avisa quantas subtarefas estão sem data e hora. As barras tracejadas usam a data de criação e a da última edição, que não dizem quando o trabalho deve acontecer, e por isso o portal não declara atraso.',
  },
  {
    kind: 'step',
    title: 'Sugerir pelas horas',
    text: 'Em **Fonte das datas**, escolha “Sugestão pelas horas”. Cada fase começa quando a anterior termina e cada pessoa segue a própria capacidade diária. As barras com contorno são a sugestão do portal e nada é gravado no Jira.',
  },
  {
    kind: 'li',
    text: '**Filtros:** Todas, Atrasadas, Podem atrasar, Em andamento e Minhas, além de busca por chave, título ou pessoa e filtros por tipo, status, responsável e período.',
  },
  {
    kind: 'li',
    text: '**Simulação:** no detalhe de uma fase, “E se esta fase atrasar?” mostra quanto as fases seguintes da história se deslocam. Nada é gravado no Jira e “Limpar simulação” volta ao normal.',
  },
  { kind: 'h2', text: 'Próxima sprint: as horas cabem nas pessoas?' },
  {
    kind: 'p',
    text: 'Em **Métricas › Por papel**, troque a chave para **Próxima sprint**. O portal lê no Jira, na hora e com o seu token, as issues da próxima sprint do quadro e soma as horas estimadas por papel (Developer, QA...) e por pessoa. É só leitura e só para a liderança. Nada é gravado no Jira.',
  },
  {
    kind: 'li',
    text: '**Cabe ou não cabe:** cada papel e o time inteiro mostram as horas alocadas contra a capacidade, com o texto “cabe, sobram X h” ou “não cabe, passam X h”. Por pessoa há o sinal de **folga** (abaixo de 60%), **acima da capacidade** (acima de 100%) ou **sobrecarga** (acima de 120%). Quem ainda não recebeu issue aparece com 0 h alocadas.',
  },
  {
    kind: 'li',
    text: '**Preencher a capacidade:** clique em **Preencher** na linha da pessoa e informe os dias de codificação e teste, os dias de regressivo e as horas por dia. A capacidade é (dias de codificação e teste + dias de regressivo) × horas por dia, como na planilha. O valor é por sprint e é o mesmo do Sprint Planner.',
  },
  {
    kind: 'li',
    text: '**De onde veio o número:** em cada pessoa a tela diz se a capacidade foi **preenchida** para esta sprint, veio **da sprint anterior** ou foi **calculada pelo calendário** (horas por dia × dias úteis, sem feriados e ausências). Com os dois campos de dias em 0, volta a ser calculada.',
  },
  {
    kind: 'li',
    text: '**Limites:** issue sem estimativa e issue sem responsável são contadas à parte, nunca como zero escondido. Sem datas na sprint do Jira, a capacidade não é calculada e a tela avisa.',
  },
  { kind: 'h2', text: 'Meu painel: os cartões do Resumo' },
  {
    kind: 'p',
    text: 'No Resumo, **Meu painel** mostra os cartões que você escolhe, cada um com o número, a variação contra o dia anterior, a meta com dono e uma frase de conclusão. A escolha é sua e vale para você. Para a liderança há três cartões que mostram pessoas e horas: **Horas concluídas** (o percentual das horas estimadas já entregues), **Horas sem apontamento** (quem não lançou horas no último dia útil, sem contar feriado e folga) e **Capacidade da sprint** (a carga de cada pessoa, destacando quem passa de 120%). Sem dado suficiente o cartão diz “Sem dado”, nunca um zero.',
  },
  { kind: 'h2', text: 'Painéis por papel' },
  {
    kind: 'li',
    text: '**Execução:** para quem desenvolve, testa ou desenha. Mostra o seu progresso, as suas tarefas por status e os seus bugs em aberto.',
  },
  {
    kind: 'li',
    text: '**Product Owner:** o que foi entregue em relação aos itens da sprint, o escopo por tipo e o que está em andamento.',
  },
  {
    kind: 'li',
    text: '**Agile Master:** o percentual entregue, os status, os bugs e o atalho para o [Plano de ação](/manual/action-plan).',
  },
  {
    kind: 'li',
    text: '**Tech Lead:** o esforço por tipo, o que espera Code Review ou está em QA e a carga por pessoa.',
  },
  {
    kind: 'li',
    text: '**People Lead:** as horas estimadas contra a capacidade da semana de cada pessoa.',
  },
  {
    kind: 'li',
    text: '**Tribo:** para quem lidera uma tribo, uma linha por squad, com o que foi concluído e o que está atrasado.',
  },
  {
    kind: 'li',
    text: '**Consultas JQL:** painéis com consultas do Jira escritas por você. Ficam guardados neste navegador.',
  },
  {
    kind: 'warn',
    text: 'Quem lidera vê todos os painéis. As demais pessoas veem o painel do próprio papel e as consultas JQL. O painel por papel organiza a leitura, não é uma trava de acesso: todo mundo da squad lê as mesmas issues.',
  },
  { kind: 'module-api', moduleId: 'squad' },
  { kind: 'h2', text: 'Dúvidas comuns' },
  {
    kind: 'faq',
    q: 'Por que aparece “sem dados desta squad ainda”?',
    a: 'A squad ainda não foi sincronizada com o Jira. Conecte o seu Jira em Configurar e use Sincronizar. O portal nunca mostra 0% inventado: sem dado, ele diz o próximo passo.',
  },
  {
    kind: 'faq',
    q: 'O que o botão Atualizar faz?',
    a: 'Relê o que já está salvo no portal. Para buscar dados novos no Jira, use Sincronizar.',
  },
  {
    kind: 'faq',
    q: 'O cronograma mexe nas datas do Jira?',
    a: 'Não. A sugestão pelas horas e a simulação só existem na tela e nada é gravado no Jira.',
  },
];
