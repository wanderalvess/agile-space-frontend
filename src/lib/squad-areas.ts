/**
 * Mapa da área Squad: as seis áreas (abas do topo), as seções de Pessoas e de Configurações (menu à esquerda),
 * quem vê o quê e para onde vão as rotas antigas. Só funções e dados puros, para o teste cobrir o que a URL promete.
 *
 * Regra de acesso: sempre `isLeadership` do UserContext (a bandeira do vínculo no servidor), nunca o nome do cargo.
 */

import { HUB_TABS, resolveHubLocation, hubHref, type HubTab } from './squad-hub';

export type SquadAreaId = HubTab | 'pessoas' | 'configuracoes';

export interface SquadArea {
  id: SquadAreaId;
  label: string;
  href: string;
}

export const SQUAD_AREAS: readonly SquadArea[] = [
  ...HUB_TABS.map((t) => ({ id: t.id, label: t.label, href: hubHref(t.id) })),
  { id: 'pessoas', label: 'Pessoas', href: '/squad/pessoas' },
  { id: 'configuracoes', label: 'Configurações', href: '/squad/configuracoes' },
];

/** Áreas que o perfil enxerga: quem não lidera não vê Configurações (Pessoas fica só com o Time). */
export function visibleAreas(isLeadership: boolean): SquadArea[] {
  return SQUAD_AREAS.filter((a) => a.id !== 'configuracoes' || isLeadership);
}

// ── Seções ─────────────────────────────────────────────────────────────────────────────

export type PessoasSectionId = 'time' | 'capacidade' | 'acompanhamento' | 'pedidos';
export type ConfigSectionId = 'jira' | 'sub-tarefas' | 'fases' | 'cerimonias' | 'quadro' | 'datas' | 'avisos';

export interface SquadSection<Id extends string = string> {
  id: Id;
  label: string;
  href: string;
  /** Só aparece para a liderança (ou, nos Pedidos, para quem aprova). */
  leadershipOnly?: boolean;
}

export const PESSOAS_SECTIONS: readonly SquadSection<PessoasSectionId>[] = [
  { id: 'time', label: 'Time', href: '/squad/pessoas' },
  { id: 'capacidade', label: 'Capacidade', href: '/squad/pessoas/capacidade', leadershipOnly: true },
  { id: 'acompanhamento', label: 'Acompanhamento', href: '/squad/pessoas/acompanhamento', leadershipOnly: true },
  { id: 'pedidos', label: 'Pedidos', href: '/squad/pessoas/pedidos' },
];

export const CONFIG_SECTIONS: readonly SquadSection<ConfigSectionId>[] = [
  { id: 'jira', label: 'Jira', href: '/squad/configuracoes/jira' },
  { id: 'sub-tarefas', label: 'Sub-tarefas', href: '/squad/configuracoes/sub-tarefas' },
  { id: 'fases', label: 'Fases', href: '/squad/configuracoes/fases' },
  { id: 'cerimonias', label: 'Cerimônias', href: '/squad/configuracoes/cerimonias' },
  { id: 'quadro', label: 'Quadro', href: '/squad/configuracoes/quadro' },
  { id: 'datas', label: 'Datas', href: '/squad/configuracoes/datas' },
  { id: 'avisos', label: 'Avisos', href: '/squad/configuracoes/avisos' },
];

export interface SectionAccess {
  isLeadership: boolean;
  /** O servidor diz que a pessoa aprova pedidos de vínculo desta squad. */
  canApprove?: boolean;
}

/**
 * Seções de Pessoas que a pessoa vê. Liderança vê todas; quem só aprova pedidos vê Time e Pedidos;
 * os demais veem só o Time.
 */
export function visiblePessoasSections(access: SectionAccess): SquadSection<PessoasSectionId>[] {
  return PESSOAS_SECTIONS.filter((s) => {
    if (access.isLeadership) return true;
    if (s.id === 'pedidos') return !!access.canApprove;
    return !s.leadershipOnly;
  });
}

/** Seções de Configurações: só a liderança chega aqui. */
export function visibleConfigSections(isLeadership: boolean): SquadSection<ConfigSectionId>[] {
  return isLeadership ? [...CONFIG_SECTIONS] : [];
}

/** Área a que o caminho pertence (para marcar a aba do topo). Caminho fora da Squad devolve null. */
export function areaForPath(pathname: string): SquadAreaId | null {
  const path = pathname.split('?')[0].replace(/\/+$/, '') || '/';
  if (path === '/squad') return 'resumo';
  if (!path.startsWith('/squad/')) return null;
  const second = path.split('/')[2];
  const found = SQUAD_AREAS.find((a) => a.id !== 'resumo' && a.href === `/squad/${second}`);
  return found ? found.id : null;
}

/** Seção ativa dentro de uma área, pelo caminho. O caminho exato da primeira seção (Time, Jira) é o padrão. */
export function sectionForPath<Id extends string>(sections: readonly SquadSection<Id>[], pathname: string): Id {
  const path = pathname.split('?')[0].replace(/\/+$/, '');
  const hit = sections.find((s) => path === s.href);
  return (hit ?? sections[0]).id;
}

// ── Rotas antigas ──────────────────────────────────────────────────────────────────────

export interface SquadRedirect {
  source: string;
  destination: string;
  permanent: true;
  has?: Array<{ type: 'query'; key: string; value?: string }>;
}

/**
 * Rotas soltas que viraram seções da Squad (redirect permanente no next.config). Nenhuma origem repete o destino,
 * então não há laço; o que vem na query (`?squadId=`, `?onboarding=1`) segue junto. O `/squad?tab=` antigo não entra
 * aqui, porque a origem é o próprio destino: ele é resolvido na página, por `legacySquadRedirect`.
 */
export const SQUAD_REDIRECTS: SquadRedirect[] = [
  { source: '/squad/roster', has: [{ type: 'query', key: 'tab', value: 'pedidos' }], destination: '/squad/pessoas/pedidos', permanent: true },
  { source: '/squad/roster', destination: '/squad/pessoas', permanent: true },
  { source: '/acompanhamento', destination: '/squad/pessoas/acompanhamento', permanent: true },
  // Pessoas › Avisos juntou-se a Configurações › Avisos (o que é da pessoa foi para Meu espaço › Notificações).
  { source: '/squad/pessoas/avisos', destination: '/squad/configuracoes/avisos', permanent: true },
  { source: '/subtarefas', destination: '/squad/configuracoes/sub-tarefas', permanent: true },
  { source: '/envios-jira', destination: '/squad/configuracoes/jira', permanent: true },
  // Os painéis por papel viraram atalhos para perguntas das Métricas. Tech Lead e Tribo têm pergunta própria.
  { source: '/squad/dashboards/tech-lead', destination: '/squad/metricas?pergunta=qualidade', permanent: true },
  { source: '/squad/dashboards/tribe-level', destination: '/squad/metricas?pergunta=tribo', permanent: true },
  { source: '/squad/dashboards/:papel', destination: '/squad/metricas?pergunta=papel&papel=:papel', permanent: true },
  { source: '/squad/dashboards', destination: '/squad/metricas?pergunta=papel', permanent: true },
  { source: '/squad/panels', destination: '/squad/metricas?pergunta=papel', permanent: true },
];

type SearchParamValue = string | string[] | undefined;

/**
 * Para onde o `/squad` antigo manda: `?tab=` (e `?view=`) viram a rota da aba, `?settings=1` abre as Configurações.
 * Os demais parâmetros (`sprint`, `papel`…) são preservados. Devolve null quando já é o Resumo sem atalho.
 */
export function legacySquadRedirect(searchParams: Record<string, SearchParamValue>): string | null {
  const first = (v: SearchParamValue) => (Array.isArray(v) ? v[0] : v);
  const hasTab = 'tab' in searchParams;
  const settings = first(searchParams.settings) === '1';
  if (!hasTab && !settings) return null;

  const rest = new URLSearchParams();
  for (const [key, value] of Object.entries(searchParams)) {
    if (key === 'tab' || key === 'view' || key === 'settings' || value === undefined) continue;
    // Na aba Métricas, `pergunta` e `papel` fazem parte do destino (resolvidos abaixo), não são sobra.
    if (hasTab && key === 'pergunta') continue;
    for (const v of Array.isArray(value) ? value : [value]) rest.append(key, v);
  }

  let base: string;
  if (hasTab) {
    const loc = resolveHubLocation(first(searchParams.tab), first(searchParams.view), first(searchParams.pergunta));
    base = hubHref(loc.tab, { question: loc.question });
  } else {
    base = '/squad/configuracoes/jira';
  }
  const query = rest.toString();
  if (!query) return base;
  return `${base}${base.includes('?') ? '&' : '?'}${query}`;
}
