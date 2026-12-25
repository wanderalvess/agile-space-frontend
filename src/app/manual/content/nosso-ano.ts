import type { ManualBlock } from './types';

export const NOSSO_ANO_CONTENT: ManualBlock[] = [
  {
    kind: 'idea',
    text: 'No fim do ano, cada squad conta o seu ano em poucos cartões e mostra para as outras no Mural da Virada. É uma comemoração: não tem ranking entre squads, nem número por pessoa.',
  },
  { kind: 'h2', text: 'Quando acontece' },
  { kind: 'p', text: 'A história pode ser montada de 1º de dezembro a 15 de janeiro. O botão Nosso (ano) aparece na Home de 15 de dezembro a 15 de janeiro. Depois disso, as histórias continuam no mural, só para ver.' },
  { kind: 'h2', text: 'Para todo mundo da squad' },
  { kind: 'step', title: 'Escreva a sua frase', text: 'No mural, clique em Escrever a minha frase. Dá para contar o momento do ano, agradecer a alguém e dizer o que você quer para o ano que vem. São até 140 letras em cada uma.' },
  { kind: 'step', title: 'Veja as outras squads', text: 'Cada squad é um fogo no céu do mural. Clique em Ver a história para passar os cartões.' },
  { kind: 'step', title: 'Comemore e deixe um recado', text: 'Cada reação acende uma estrela no mesmo céu, que é de todas as squads. Um ponto no botão de recados mostra que já há mensagens ali.' },
  { kind: 'h2', text: 'Para a liderança da squad' },
  { kind: 'step', title: 'Monte a história', text: 'Em Montar a nossa, escolha os cartões, marque até seis frases do time, escreva o desejo da squad e, se quiser, os destaques das entregas. Tudo é salvo sozinho.' },
  { kind: 'step', title: 'Compartilhe', text: 'Até você compartilhar, só a squad vê o rascunho. Ao compartilhar, a história entra no mural e a squad é avisada. Dá para mudar depois ou tirar do mural.' },
  { kind: 'step', title: 'Leve para um grupo', text: 'Escolha fundo, cores, formato e o que mostrar na imagem. Dá para usar uma foto sua, na imagem inteira ou em uma parte dela, e arrastar para escolher o que aparece. Depois baixe ou compartilhe. A imagem não leva nome de pessoas nem as frases do time.' },
  { kind: 'h2', text: 'De onde vêm os números' },
  { kind: 'li', text: '**Entregamos:** tarefas concluídas no Jira, sem contar subtarefas, épicos e canceladas. Quando o Portal não tem o ano inteiro, o cartão diz desde quando conta.' },
  { kind: 'li', text: '**Decidimos:** tarefas votadas no Scrum Poker. Votar de novo a mesma tarefa na mesma sala conta uma vez.' },
  { kind: 'li', text: '**Aprendemos:** retros com pelo menos um cartão, e o cartão mais votado do ano, sem dizer quem escreveu.' },
  { kind: 'warn', text: 'Horas, atrasos e notas do Radar de clima não entram na história. A foto usada na imagem fica só no seu aparelho.' },
  { kind: 'h2', text: 'Dúvidas comuns' },
  { kind: 'faq', q: 'Por que falta um cartão na nossa história?', a: 'Cartão sem dado não aparece. Se a squad não fez retro no Portal, por exemplo, o cartão Aprendemos fica de fora.' },
  { kind: 'faq', q: 'A minha frase aparece para todo mundo?', a: 'Só se a liderança escolher. Nesse caso, ela aparece com o seu primeiro nome. Se você mudar o texto depois, a liderança precisa escolher de novo.' },
  { kind: 'faq', q: 'Quem apaga um recado?', a: 'Quem escreveu e a liderança da squad que recebeu.' },
];
