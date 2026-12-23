import type { ManualBlock } from './types';

export const PESQUISAS_CONTENT: ManualBlock[] = [
  {
    kind: 'idea',
    text: 'A pesquisa livre, dentro do Radar de clima, serve para perguntar o que as pessoas acharam de uma ferramenta, de uma entrega ou do clima da squad, e mostrar o resultado a quem decide. Você escolhe as perguntas, o tipo de cada uma e se quem responde aparece ou não.',
  },
  { kind: 'h2', text: 'Como usar' },
  { kind: 'step', title: 'Crie a pesquisa', text: 'No Radar de clima, clique em Nova pesquisa e escolha Pesquisa livre. Escolha um modelo (Teste de uma ferramenta, Entrega ou projeto, NPS rápido ou Em branco) para já vir com perguntas. Dê um título, diga sobre o quê é (uma ferramenta, uma entrega ou projeto, o clima da squad ou um tema livre) e escreva as perguntas.' },
  { kind: 'step', title: 'Escolha como as pessoas aparecem', text: 'Anônima, confidencial ou com nome. Quem responde lê essa escolha antes de enviar.' },
  { kind: 'step', title: 'Mande o link', text: 'Ao criar, você recebe o link para responder. Quem tem o link na pesquisa anônima responde sem precisar de conta.' },
  { kind: 'step', title: 'Veja o relatório', text: 'Ele mostra quantas pessoas responderam, a adesão, a nota média, o NPS, a porcentagem de sim, as respostas por dia e os comentários. Serve para provar que a ferramenta foi testada e usada.' },
  { kind: 'h2', text: 'Tipos de pergunta' },
  { kind: 'li', text: '**Nota de 1 a 5:** mostra a média e quantas pessoas deram cada nota.' },
  { kind: 'li', text: '**NPS de 0 a 10:** mostra o índice de recomendação (promotores menos detratores).' },
  { kind: 'li', text: '**Sim ou não**, **escolha única** e **várias opções**: mostram quantas pessoas escolheram cada opção.' },
  { kind: 'li', text: '**Semáforo** e **emoji:** respostas rápidas de humor, como no Radar de clima.' },
  { kind: 'li', text: '**Texto livre:** os comentários aparecem no relatório, em ordem embaralhada.' },
  { kind: 'h2', text: 'Privacidade' },
  { kind: 'li', text: '**Anônima:** não pede login e o sistema não guarda quem respondeu. Ninguém vê o autor, nem quem criou a pesquisa. O sistema só lembra, neste navegador, que a pesquisa já foi respondida, para evitar resposta repetida.' },
  { kind: 'li', text: '**Confidencial:** pede login. Só quem criou vê o nome de quem respondeu; quem recebe o relatório vê sem nome.' },
  { kind: 'li', text: '**Com nome:** pede login e o nome aparece junto de cada resposta.' },
  { kind: 'li', text: '**Mínimo de respostas:** enquanto houver menos respostas que o mínimo escolhido, o relatório não mostra números, para que ninguém seja identificado por exclusão. Depois da primeira resposta, esse mínimo pode subir, mas não pode baixar.' },
  { kind: 'warn', text: 'Na pesquisa anônima, quem limpa os dados do navegador ou usa outro aparelho consegue responder de novo, porque o sistema não sabe quem é. E depois de enviar não dá para trocar as respostas.' },
  { kind: 'h2', text: 'Dúvidas comuns' },
  { kind: 'faq', q: 'Posso perguntar sobre uma pessoa?', a: 'Pergunte sobre o que a pessoa fez, como uma ferramenta ou uma entrega ("o Espaço Ágil melhora sua produtividade?"). A pesquisa mostra o nome de quem criou só como crédito.' },
  { kind: 'faq', q: 'Qual a diferença para o Radar de clima?', a: 'São dois tipos no mesmo lugar: em Radar de clima, Nova pesquisa, você escolhe. O Clima da squad é feito na hora da cerimônia, sempre anônimo e com escalas fixas. A Pesquisa livre tem perguntas e tipos livres e pode ficar aberta por dias.' },
  { kind: 'faq', q: 'Quem pode ver o relatório?', a: 'Quem criou a pesquisa, as pessoas que ela escolheu para ver o resultado e um administrador.' },
];
