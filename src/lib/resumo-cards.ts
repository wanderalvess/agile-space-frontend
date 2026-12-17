/**
 * Catálogo dos cartões do "Meu painel" (aba Resumo). Cada cartão diz quando usar. Os números, a conclusão e o
 * semáforo vêm do servidor (regra fixa, nunca IA); aqui só ficam o catálogo, a escolha da pessoa e as metas.
 */

export const SUMMARY_CARDS_PREF_KEY = 'squad-resumo-cartoes';
export const SUMMARY_GOALS_PREF_KEY = 'squad-resumo-metas';

export type ResumoCardId =
  | 'mudou-ontem' | 'concluidos' | 'em-andamento' | 'parados' | 'bugs' | 'horas'
  | 'progresso-horas' | 'sem-apontamento' | 'capacidade';

export interface ResumoCardDef {
  id: ResumoCardId;
  title: string;
  /** Quando vale a pena ter este cartão no painel. */
  whenToUse: string;
  /** Aceita meta com dono (só liderança). */
  goal: boolean;
  /** Só a liderança da squad enxerga (o servidor também recusa). */
  leadershipOnly: boolean;
}

export const RESUMO_CARDS: readonly ResumoCardDef[] = [
  { id: 'mudou-ontem', title: 'O que mudou desde ontem', whenToUse: 'Para abrir o dia sabendo o que andou e o que parou, sem entrar no quadro.', goal: false, leadershipOnly: false },
  { id: 'concluidos', title: 'Itens concluídos', whenToUse: 'Para acompanhar o ritmo de entrega da sprint contra o dia anterior e a sprint passada.', goal: true, leadershipOnly: false },
  { id: 'em-andamento', title: 'Em andamento', whenToUse: 'Para perceber trabalho demais aberto ao mesmo tempo.', goal: false, leadershipOnly: false },
  { id: 'parados', title: 'Itens parados', whenToUse: 'Para achar o que está sem mudança há dias antes que vire atraso.', goal: true, leadershipOnly: false },
  { id: 'bugs', title: 'Bugs na sprint', whenToUse: 'Para ver se a qualidade está pesando na sprint.', goal: true, leadershipOnly: false },
  { id: 'progresso-horas', title: 'Horas concluídas', whenToUse: 'Para ver quanto das horas estimadas da sprint já foi entregue, contra o ritmo esperado.', goal: true, leadershipOnly: true },
  { id: 'sem-apontamento', title: 'Horas sem apontamento', whenToUse: 'Para saber quem não lançou horas no último dia útil, sem abrir o Acompanhamento.', goal: false, leadershipOnly: true },
  { id: 'capacidade', title: 'Capacidade da sprint', whenToUse: 'Para achar quem está acima do que cabe nos dias que faltam e redistribuir a tempo.', goal: false, leadershipOnly: true },
  { id: 'horas', title: 'Horas registradas', whenToUse: 'Para a liderança conferir se os apontamentos acompanham o trabalho.', goal: true, leadershipOnly: true },
];

/** Unidade das linhas de um cartão de lista (o servidor manda só o número). */
export const ITEM_UNITS: Readonly<Record<string, string>> = { capacidade: '%', 'sem-apontamento': 'h' };

export const DEFAULT_SUMMARY_CARDS: readonly ResumoCardId[] = ['mudou-ontem', 'concluidos', 'parados'];

const IDS = new Set<string>(RESUMO_CARDS.map((c) => c.id));

export function cardDef(id: string): ResumoCardDef | undefined {
  return RESUMO_CARDS.find((c) => c.id === id);
}

/** Cartões que a pessoa pode escolher (membro comum não vê os só da liderança). */
export function availableCards(leadership: boolean): ResumoCardDef[] {
  return RESUMO_CARDS.filter((c) => leadership || !c.leadershipOnly);
}

/** Escolha guardada -> lista válida, sem repetição, na ordem do catálogo. Sem escolha: o padrão. */
export function resolveSummaryCards(stored: unknown, leadership: boolean): ResumoCardId[] {
  if (!Array.isArray(stored)) return [...DEFAULT_SUMMARY_CARDS];
  const wanted = new Set(stored.filter((v): v is string => typeof v === 'string' && IDS.has(v)));
  return availableCards(leadership).filter((c) => wanted.has(c.id)).map((c) => c.id);
}

export interface CardGoal {
  valor: number;
  dono: string;
}

export type GoalsStore = Record<string, Record<string, CardGoal>>;

/** Metas desta squad guardadas pela pessoa; entrada inválida é ignorada. */
export function goalsOf(stored: unknown, squadId: string): Record<string, CardGoal> {
  const mine = (stored as GoalsStore | null)?.[squadId];
  const out: Record<string, CardGoal> = {};
  if (!mine || typeof mine !== 'object') return out;
  for (const [id, g] of Object.entries(mine)) {
    const valor = Number((g as CardGoal)?.valor);
    if (cardDef(id)?.goal && Number.isFinite(valor) && valor >= 0) out[id] = { valor, dono: String((g as CardGoal).dono ?? '').trim() };
  }
  return out;
}

/** Devolve o armazenamento inteiro com as metas desta squad trocadas, sem mexer nas outras squads. */
export function withGoals(stored: unknown, squadId: string, goals: Record<string, CardGoal>): GoalsStore {
  const base: GoalsStore = stored && typeof stored === 'object' && !Array.isArray(stored) ? { ...(stored as GoalsStore) } : {};
  base[squadId] = goals;
  return base;
}

// ── Forma de resposta do servidor (a mesma para todos os cartões) ──────────────────────

export type Semaforo = 'verde' | 'amarelo' | 'vermelho';

export interface ResumoCardData {
  id: string;
  titulo: string;
  estado: 'ok' | 'sem-dado';
  valor: number | null;
  unidade: string;
  janela: string;
  conclusao: string;
  variacao: { ontem: number | null; sprintAnterior: number | null };
  meta: { valor: number; dono: string | null; semaforo: Semaforo } | null;
  itens: { rotulo: string; valor: number | null; variacao: number | null }[];
}

export interface ResumoForaHoje {
  data: string;
  feriado: string | null;
  pessoas: { nome: string; motivo: string | null }[];
}

/** Texto da meta: o semáforo nunca é só cor. */
export function goalText(meta: NonNullable<ResumoCardData['meta']>, unit: string): string {
  const state = meta.semaforo === 'verde' ? 'dentro da meta' : meta.semaforo === 'amarelo' ? 'perto da meta' : 'fora da meta';
  return `Meta ${meta.valor} ${unit}${meta.dono ? ` · dono: ${meta.dono}` : ''} · ${state}`;
}
