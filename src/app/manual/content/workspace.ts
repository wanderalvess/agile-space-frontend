import type { ManualBlock } from './types';

export const WORKSPACE_CONTENT: ManualBlock[] = [
  {
    kind: 'idea',
    text: 'O Meu espaço é o seu canto no portal. Tudo o que você guarda aqui, como tarefas, notas, atalhos e snippets, é visível só para você. Nem a sua squad nem os administradores veem esses itens.',
  },
  { kind: 'h2', text: 'As abas do Meu espaço' },
  {
    kind: 'step',
    title: 'Início',
    text: '**Precisa de você** junta ações suas com prazo, radar sem resposta, itens parados no Jira e dias úteis sem horas, cada um com o botão que resolve. **Comigo na sprint** mostra os seus itens do Jira e **Minha semana**, as suas horas de segunda a sexta. Em **Captura rápida** você anota e escolhe se vira tarefa ou nota. **Agora na squad** leva às salas abertas, e **Copiar resumo da daily** monta o texto de ontem e hoje.',
  },
  {
    kind: 'step',
    title: 'Kanban',
    text: 'Três colunas: A Fazer, Em Andamento e Concluído. Arraste o cartão para outra coluna para mudar o status, ou clique nele para editar título, descrição, passos, prazo, urgência e status. Os seus itens do Jira em aberto na sprint aparecem ao lado, só para leitura (dá para esconder). **Concluído** mostra a semana; as anteriores ficam em **Ver arquivadas**. Numa tarefa concluída, **Registrar horas** leva o tempo para Meu trabalho. Dentro da coluna os cartões ficam do mais recente para o mais antigo; a ordem manual ainda não é guardada.',
  },
  {
    kind: 'step',
    title: 'Notas',
    text: 'Mural de notas coloridas. O texto é salvo sozinho poucos segundos depois que você para de digitar, e ao trocar de aba. Cada nota pode ter título e etiquetas, e os modelos (daily, 1:1, reunião, defeito) já trazem os tópicos. O sino da nota marca um **lembrete**: no dia e na hora escolhidos, chega um aviso no seu sino. Citou uma issue, como VD-2044? Ela vira link para o Jira. Dá também para fixar no topo, arquivar, trocar a cor ou transformar em tarefa do Kanban.',
  },
  {
    kind: 'step',
    title: 'Biblioteca',
    text: '**Tudo** busca em atalhos, prompts, snippets e nos itens da squad de uma vez, com os mais usados na frente. **Da squad** é a biblioteca que a liderança mantém e a squad inteira usa. **Atalhos** são links rápidos com nome, ícone e cor; só endereços http ou https são aceitos e, se você digitar sem o início, o portal completa com https. **Prompts** mostra os seus itens do [Prompt Hub](/manual/prompt-hub). **Snippets** é o seu caderno de código, com destaque por linguagem e botão de copiar.',
  },
  {
    kind: 'step',
    title: 'Histórico',
    text: 'Poker, retrospectivas, Reviews, Brainstormings e radares de clima de que você participou ou que criou, em todas as suas squads, por mês. Dá para buscar pelo nome e ver onde ainda há ação sua aberta. No topo ficam os seus números do ano.',
  },
  {
    kind: 'step',
    title: 'Conta',
    text: 'No topo, o que falta ligar para o Portal ficar completo. São três subabas. **Perfil** é a mesma ficha do Meu perfil do menu: nome, foto, cargo, squads, a conexão com o Jira (o único lugar onde o token se informa), senha e aparência. Cargo e squad vêm do Jira, do convite ou de um pedido de vínculo aprovado, e você não escolhe papéis de liderança sozinho. Entre Desenvolvedor(a) e Analista de QA você mesmo troca, na linha **Cargo**, sem pedir a ninguém. **Notificações** reúne os seus avisos. **Conexões** mostra se o Jira está conectado e guarda os dados do TDN, a Agenda do Google e as suas chaves de API pessoais.',
  },
  { kind: 'h2', text: 'Meu trabalho: o que você fez, no Jira e fora dele' },
  {
    kind: 'p',
    text: 'A aba **Meu trabalho** lista as tarefas em que você lançou horas no Jira, com número, nome, tipo e as horas que **você** lançou em cada uma (horas de colegas na mesma tarefa não entram). Ela lê o Jira na hora com o seu token, então precisa da sua conta do Jira cadastrada e do token em Conexão Jira.',
  },
  {
    kind: 'li',
    text: '**Período:** começa nos últimos 14 dias. Troque para esta semana, a sprint ou o mês, ou use Personalizado para 7, 30 ou 90 dias e datas à escolha (até um ano).',
  },
  {
    kind: 'li',
    text: '**Filtros:** a busca acha por número, nome, stack ou observação. Também dá para filtrar por tipo e por stack. Na linha do resumo, **Sem stack** e **Sem observação** mostram só o que falta, com um clique.',
  },
  {
    kind: 'li',
    text: '**Horas por dia e por stack:** clique num dia do gráfico para ver só ele. Dia útil sem horas aparece em vermelho; feriado e folga, não. Clicar numa stack filtra a lista.',
  },
  {
    kind: 'li',
    text: '**Resumo pronto:** textos para a daily, o 1:1 com a liderança e o fechamento por stack, montados das suas horas. Ajuste e copie. **Exportar para Excel** baixa o que está na lista.',
  },
  {
    kind: 'li',
    text: '**Várias de uma vez:** marque as tarefas na lista e escolha a stack para todas.',
  },
  {
    kind: 'li',
    text: '**Stack e observação:** em cada linha, escolha Java, Banco, Delphi, WSH ou Gestão e escreva uma observação de até 500 caracteres. Salva ao escolher a stack e ao sair do campo da observação. Ficam salvas só para você, no portal; as horas não mudam aqui.',
  },
  {
    kind: 'li',
    text: '**Trabalho fora do Jira:** em **Adicionar trabalho fora do Jira**, registre o que você fez e não está no Jira (apoio, reunião, estudo), com data, horas, stack e observação. Ele ganha um número seu, **MEU-1**, **MEU-2**…, aparece na lista com o selo "Fora do Jira" e entra no total do período. Clique no número para alterar ou excluir.',
  },
  {
    kind: 'li',
    text: '**Importar planilha:** se você controla suas tarefas numa planilha (.xlsx ou .csv), use **Importar planilha** para trazer a observação e a stack de cada tarefa. O portal acha sozinho as colunas (número da issue, observação, stack, mês), confere cada número no Jira e mostra o resumo antes de gravar. O que você já escreveu no portal é mantido, a não ser que marque "Substituir". As linhas que não forem encontradas aparecem no modal: vincule ao número certo da issue, crie como trabalho fora do Jira ou deixe para ignorar. O Jira não muda: status e tipo da planilha não são importados.',
  },
  { kind: 'h2', text: 'Notificações e lembretes pessoais' },
  {
    kind: 'p',
    text: 'Em **Conta › Notificações** fica tudo o que chega para você, num lugar só. Em **O que chega no sino** há uma chave para cada tipo de aviso; os essenciais (convites, pedidos de vínculo e suporte) ficam sempre ligados. Em **Meu Google Chat** você cola o endereço do seu espaço para os seus lembretes pessoais e as discrepâncias que você escolheu chegarem lá também.',
  },
  {
    kind: 'p',
    text: '**Avisos no aparelho:** no mesmo lugar, clique em **Receber neste aparelho** para os avisos chegarem no celular ou no computador mesmo com o portal fechado, e em **Enviar teste** para conferir. Na coluna **Aparelho** você escolhe quais tipos vão: de início, só os que pedem uma ação sua, como convite, votação, tarefa e resposta do suporte. Na tela bloqueada aparece só o tipo do aviso, sem nomes nem horas. No iPhone é preciso instalar o portal na tela de início primeiro; **Como instalar o portal** mostra o passo a passo de cada aparelho. Ao sair da conta, os avisos param; ao entrar de novo no mesmo aparelho, eles voltam.',
  },
  {
    kind: 'p',
    text: 'Em **Minhas squads** há um bloco para cada squad em que você está, com o nome dela, então a escolha vale sempre para a squad certa, qualquer que seja a squad aberta no cabeçalho.',
  },
  {
    kind: 'li',
    text: '**Quem lidera a squad:** liga ou desliga no sino o resumo diário de **Horas no Jira** e o aviso de **Entregas de dono único**. Quem lidera mais de uma squad pode **juntar as horas** de todas num aviso só. O link **Avisos da squad** abre Squad › Configurações › Avisos já na squad certa.',
  },
  {
    kind: 'li',
    text: '**Todos:** em **Discrepâncias da sprint**, escolhem receber os próprios itens sem estimativa, parados ou sem responsável; quem lidera pode escolher o panorama da squad. Quando a liderança recebe o resumo das horas lançadas, o bloco da squad diz isso a todos do time.',
  },
  {
    kind: 'p',
    text: 'Em **Lembretes pessoais** há três avisos que falam só de você. Todos começam **desligados**, e a chave grava na hora. Depois de ligar, escolha o horário (e o dia ou o limite, quando o aviso pede) e use **Enviar um teste agora** para ver como fica.',
  },
  {
    kind: 'li',
    text: '**Lembrete de horas:** em dia útil, no horário escolhido (padrão 09:30), avisa se você não registrou horas no Jira no dia útil anterior. Folga, feriado e dia sem leitura recente das horas não geram aviso.',
  },
  {
    kind: 'li',
    text: '**Meus itens parados:** avisa quando um item no seu nome está parado há tantos dias quanto você definir (padrão 3), com as chaves dos itens.',
  },
  {
    kind: 'li',
    text: '**Resumo semanal da sprint:** uma vez por semana, no dia e hora escolhidos (padrão sexta às 16:00), com seus itens concluídos, em andamento e a fazer, as horas lançadas na semana e quantos dias úteis faltam.',
  },
  {
    kind: 'p',
    text: 'Para receber esses avisos, a sua conta do Jira precisa estar cadastrada. Quando não há nada a avisar, nada é enviado, e o teste diz o motivo.',
  },
  { kind: 'h2', text: 'Limites e atalhos' },
  {
    kind: 'li',
    text: '**Limites:** até 2.000 itens de cada tipo (tarefas, notas, atalhos e snippets). Notas e snippets aceitam textos longos, mas há um teto; se passar, o portal avisa.',
  },
  {
    kind: 'li',
    text: '**Busca rápida:** use o botão Buscar em tudo, ou Ctrl/⌘ + K, para pular entre as abas e criar tarefa, nota ou snippet sem tirar a mão do teclado.',
  },
  {
    kind: 'li',
    text: '**Chaves de API:** na aba Conta, em Conexões, você gera as chaves pessoais para scripts e agentes. Veja [Integrações e API](/manual/integracoes).',
  },
  { kind: 'h2', text: 'Quando algo dá errado' },
  {
    kind: 'li',
    text: '**Erro ao salvar:** uma mensagem em vermelho explica o motivo. Em tarefas e atalhos a janela continua aberta com o que você digitou, para tentar de novo.',
  },
  {
    kind: 'li',
    text: '**Dados não aparecem:** se a lista não carregar, o portal avisa. Recarregue a página: o conteúdo não foi apagado.',
  },
  { kind: 'h2', text: 'Dúvidas comuns' },
  {
    kind: 'faq',
    q: 'Meu líder consegue ver as minhas notas?',
    a: 'Não. Notas, tarefas, atalhos e snippets são só seus, inclusive para administradores. A exceção é o que a liderança coloca na biblioteca Da squad, que a squad inteira vê.',
  },
  {
    kind: 'faq',
    q: 'Meus links antigos de abas (atalhos, perfil) pararam de funcionar?',
    a: 'Não. Os endereços das abas antigas continuam levando ao mesmo conteúdo, dentro das abas Biblioteca e Conta.',
  },
];
