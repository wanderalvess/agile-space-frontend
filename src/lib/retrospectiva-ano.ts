import type { WorkResult } from '@/lib/meu-trabalho';

/** Resposta de GET /me/retrospectiva-do-ano/{ano}: só o que é da própria pessoa. */
export interface NumerosDoAno {
  ano: number;
  pokerSalas: number;
  pokerTarefas: number;
  pokerConsensos: number;
  retros: number;
  retroCartoes: number;
  retroVotosRecebidos: number;
  ideias: number;
}

export interface Destaque {
  valor: string;
  rotulo: string;
  detalhe?: string;
}

const num = (n: number) => n.toLocaleString('pt-BR', { maximumFractionDigits: 1 });
const conta = (n: number, um: string, varios: string) => `${num(n)} ${n === 1 ? um : varios}`;

/** Um destaque por ritual, só dos que têm número: zero não vira cartão. */
export function destaquesDoPortal(n: NumerosDoAno): Destaque[] {
  const out: Destaque[] = [];
  if (n.pokerTarefas > 0) {
    out.push({
      valor: num(n.pokerTarefas),
      rotulo: n.pokerTarefas === 1 ? 'tarefa votada no Poker' : 'tarefas votadas no Poker',
      detalhe: n.pokerConsensos > 0 ? `em ${num(n.pokerConsensos)}, todos votaram igual` : `em ${conta(n.pokerSalas, 'sala', 'salas')}`,
    });
  }
  if (n.retros > 0) {
    out.push({ valor: num(n.retros), rotulo: n.retros === 1 ? 'retro com o time' : 'retros com o time' });
  }
  if (n.retroCartoes > 0) {
    out.push({
      valor: num(n.retroCartoes),
      rotulo: n.retroCartoes === 1 ? 'cartão seu nas retros' : 'cartões seus nas retros',
      detalhe: n.retroVotosRecebidos > 0 ? `${conta(n.retroVotosRecebidos, 'voto recebido', 'votos recebidos')} do time` : undefined,
    });
  }
  if (n.ideias > 0) {
    out.push({ valor: num(n.ideias), rotulo: n.ideias === 1 ? 'ideia no Brainstorming' : 'ideias no Brainstorming' });
  }
  return out;
}

/** Horas e tarefas do ano, de "Meu trabalho" (Jira e o que a pessoa anotou fora dele). */
export function destaquesDoTrabalho(r: WorkResult): Destaque[] {
  if (r.itens.length === 0) return [];
  // A leitura do Jira tem teto de páginas: quando ele corta, o número é um piso.
  const piso = r.truncado ? 'pelo menos ' : '';
  const maior = r.itens.reduce((a, b) => (b.horas > a.horas ? b : a));
  const tipos = new Map<string, number>();
  for (const i of r.itens) tipos.set(i.tipo, (tipos.get(i.tipo) ?? 0) + 1);
  const [tipo, quantos] = [...tipos].reduce((a, b) => (b[1] > a[1] ? b : a));
  return [
    { valor: `${piso}${num(r.horasTotais)}h`, rotulo: 'de trabalho lançadas', detalhe: maior.horas > 0 ? `a maior: ${maior.chave}, com ${num(maior.horas)}h` : undefined },
    { valor: `${piso}${num(r.itens.length)}`, rotulo: r.itens.length === 1 ? 'tarefa trabalhada' : 'tarefas trabalhadas', detalhe: tipos.size > 1 ? `o tipo mais comum: ${tipo} (${num(quantos)})` : undefined },
  ];
}
