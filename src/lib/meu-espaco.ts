/** Contrato e textos de "Meu espaço" (GET /me/meu-espaco/...). */

export interface PendingItem {
  tipo: 'ACAO' | 'RADAR' | 'PARADO';
  titulo: string;
  detalhe: string | null;
  /** ACAO: dias até o prazo (negativo = atrasada, nulo = sem prazo). PARADO: há quantos dias. */
  dias: number | null;
  squadId: string | null;
  link: string | null;
  origemId: string | null;
}

export interface MyDay {
  pendencias: PendingItem[];
  total: number;
}

export type RitualTool = 'POKER' | 'RETRO' | 'SHOWCASE' | 'HEALTH_CHECK' | 'BRAINSTORMING';

export interface MySession {
  sessao: {
    tool: RitualTool;
    id: string;
    title: string | null;
    squadId: string | null;
    squadName: string | null;
    date: string | null;
    participantsCount: number;
    status: 'LIVE' | 'ASYNC_OPEN' | 'PLANNING' | 'FINISHED';
    summary: string | null;
    durationMinutes: number | null;
    link: string;
    organizador: boolean;
    /** Resumo gravado no encerramento (o formato muda por ritual). */
    detalhe: unknown;
  };
  minhasAcoes: number;
}

const days = (n: number) => `${n} ${n === 1 ? 'dia' : 'dias'}`;

/** Etiqueta curta da pendência e o tom dela. */
export function pendingChip(p: PendingItem): { label: string; tone: 'danger' | 'warn' | 'neutral' } | null {
  if (p.tipo === 'RADAR') return null;
  if (p.tipo === 'PARADO') return { label: `Parado há ${days(p.dias ?? 0)}`, tone: 'danger' };
  if (p.dias === null || p.dias === undefined) return { label: 'Sem prazo', tone: 'neutral' };
  if (p.dias < 0) return { label: `Atrasada há ${days(-p.dias)}`, tone: 'danger' };
  if (p.dias === 0) return { label: 'Vence hoje', tone: 'warn' };
  if (p.dias === 1) return { label: 'Vence amanhã', tone: 'warn' };
  return { label: `Vence em ${days(p.dias)}`, tone: 'neutral' };
}

export function pendingAction(p: PendingItem): string {
  if (p.tipo === 'RADAR') return 'Responder';
  if (p.tipo === 'PARADO') return 'Abrir no Jira';
  return p.link?.startsWith('/retro/') ? 'Abrir a retro' : 'Abrir o plano';
}

/** Frases do "Atenção" do resumo da daily. */
export function dailyAlerts(day: MyDay | null): string[] {
  return (day?.pendencias ?? []).flatMap((p) => {
    if (p.tipo === 'PARADO') return [`${p.titulo.split(' · ')[0]} está parado há ${days(p.dias ?? 0)}`];
    if (p.tipo === 'ACAO' && p.dias !== null && p.dias <= 1) return [`ação "${p.titulo}" ${p.dias < 0 ? 'está atrasada' : p.dias === 0 ? 'vence hoje' : 'vence amanhã'}`];
    return [];
  });
}

export function greeting(hour: number): string {
  return hour < 12 ? 'Bom dia' : hour < 18 ? 'Boa tarde' : 'Boa noite';
}

/** "empresa.atlassian.net" ou "https://empresa.atlassian.net/" viram o endereço base; qualquer outra coisa, nulo. */
export function jiraBaseUrl(domain: string | null | undefined): string | null {
  const host = (domain ?? '').trim().replace(/^https?:\/\//i, '').replace(/\/.*$/, '');
  return /^[a-z0-9.-]+\.[a-z]{2,}$/i.test(host) ? `https://${host}` : null;
}
