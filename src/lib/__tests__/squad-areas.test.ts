import { describe, expect, it } from 'vitest';
import {
  CONFIG_SECTIONS,
  PESSOAS_SECTIONS,
  SQUAD_AREAS,
  SQUAD_REDIRECTS,
  areaForPath,
  legacySquadRedirect,
  sectionForPath,
  visibleAreas,
  visibleConfigSections,
  visiblePessoasSections,
} from '../squad-areas';

const ids = (xs: readonly { id: string }[]) => xs.map((x) => x.id);

describe('áreas da squad', () => {
  it('são seis, na ordem do desenho, com rotas em português, minúsculas e sem acento', () => {
    expect(SQUAD_AREAS.map((a) => [a.label, a.href])).toEqual([
      ['Resumo', '/squad'],
      ['Quadro', '/squad/quadro'],
      ['Cronograma', '/squad/cronograma'],
      ['Métricas', '/squad/metricas'],
      ['Pessoas', '/squad/pessoas'],
      ['Configurações', '/squad/configuracoes'],
    ]);
    for (const s of [...PESSOAS_SECTIONS, ...CONFIG_SECTIONS]) expect(s.href).toMatch(/^\/squad\/[a-z/-]+$/);
  });

  it('liderança vê as seis; quem não lidera fica sem Configurações', () => {
    expect(ids(visibleAreas(true))).toHaveLength(6);
    expect(ids(visibleAreas(false))).toEqual(['resumo', 'quadro', 'cronograma', 'metricas', 'pessoas']);
  });

  it('o caminho aponta a área certa', () => {
    expect(areaForPath('/squad')).toBe('resumo');
    expect(areaForPath('/squad/')).toBe('resumo');
    expect(areaForPath('/squad/quadro')).toBe('quadro');
    expect(areaForPath('/squad/pessoas/pedidos')).toBe('pessoas');
    expect(areaForPath('/squad/configuracoes/fases')).toBe('configuracoes');
    expect(areaForPath('/squad/roster')).toBeNull();
    expect(areaForPath('/workspace')).toBeNull();
  });
});

describe('seções de Pessoas e Configurações', () => {
  it('Pessoas: Time, Capacidade, Acompanhamento e Pedidos para a liderança (Avisos foi para Configurações)', () => {
    expect(ids(visiblePessoasSections({ isLeadership: true }))).toEqual(['time', 'capacidade', 'acompanhamento', 'pedidos']);
  });

  it('Pessoas: quem não lidera vê só o Time; quem aprova pedidos vê também Pedidos', () => {
    expect(ids(visiblePessoasSections({ isLeadership: false }))).toEqual(['time']);
    expect(ids(visiblePessoasSections({ isLeadership: false, canApprove: true }))).toEqual(['time', 'pedidos']);
  });

  it('Configurações: sete seções para a liderança e nenhuma para os demais', () => {
    expect(ids(visibleConfigSections(true))).toEqual(['jira', 'sub-tarefas', 'fases', 'cerimonias', 'quadro', 'datas', 'avisos']);
    expect(visibleConfigSections(false)).toEqual([]);
  });

  it('a seção ativa sai do caminho; o caminho raiz é a primeira seção', () => {
    expect(sectionForPath(PESSOAS_SECTIONS, '/squad/pessoas')).toBe('time');
    expect(sectionForPath(CONFIG_SECTIONS, '/squad/configuracoes/avisos')).toBe('avisos');
    expect(sectionForPath(CONFIG_SECTIONS, '/squad/configuracoes')).toBe('jira');
    expect(sectionForPath(CONFIG_SECTIONS, '/squad/configuracoes/sub-tarefas/')).toBe('sub-tarefas');
    expect(sectionForPath(CONFIG_SECTIONS, '/squad/configuracoes/outra')).toBe('jira');
  });
});

describe('mapa de redirecionamento das rotas soltas', () => {
  const rule = (source: string, has?: string) =>
    SQUAD_REDIRECTS.find((r) => r.source === source && (has ? r.has?.[0]?.value === has : !r.has));

  it('cada tela solta vai para a sua seção', () => {
    expect(rule('/squad/roster')?.destination).toBe('/squad/pessoas');
    expect(rule('/squad/roster', 'pedidos')?.destination).toBe('/squad/pessoas/pedidos');
    expect(rule('/acompanhamento')?.destination).toBe('/squad/pessoas/acompanhamento');
    expect(rule('/squad/pessoas/avisos')?.destination).toBe('/squad/configuracoes/avisos');
    expect(rule('/subtarefas')?.destination).toBe('/squad/configuracoes/sub-tarefas');
    expect(rule('/envios-jira')?.destination).toBe('/squad/configuracoes/jira');
    expect(rule('/squad/dashboards')?.destination).toBe('/squad/metricas?pergunta=papel');
    expect(rule('/squad/dashboards/:papel')?.destination).toBe('/squad/metricas?pergunta=papel&papel=:papel');
    expect(rule('/squad/dashboards/tech-lead')?.destination).toBe('/squad/metricas?pergunta=qualidade');
    expect(rule('/squad/dashboards/tribe-level')?.destination).toBe('/squad/metricas?pergunta=tribo');
    expect(rule('/squad/panels')?.destination).toBe('/squad/metricas?pergunta=papel');
  });

  it('a regra com ?tab=pedidos vem antes da regra geral do /squad/roster', () => {
    const idx = SQUAD_REDIRECTS.findIndex((r) => r.source === '/squad/roster' && r.has);
    const general = SQUAD_REDIRECTS.findIndex((r) => r.source === '/squad/roster' && !r.has);
    expect(idx).toBeGreaterThanOrEqual(0);
    expect(idx).toBeLessThan(general);
  });

  it('todas são permanentes e nenhuma leva a si mesma (sem laço)', () => {
    for (const r of SQUAD_REDIRECTS) {
      expect(r.permanent).toBe(true);
      expect(r.destination.split('?')[0]).not.toBe(r.source);
    }
  });
});

describe('/squad?tab= antigo', () => {
  it('sem atalho não redireciona', () => {
    expect(legacySquadRedirect({})).toBeNull();
    expect(legacySquadRedirect({ sprint: '10' })).toBeNull();
  });

  it.each([
    ['resumo', '/squad'],
    ['overview', '/squad'],
    ['painel', '/squad'],
    ['quadro', '/squad/quadro'],
    ['board', '/squad/quadro'],
    ['cronograma', '/squad/cronograma'],
    ['plans', '/squad/cronograma'],
    ['metricas', '/squad/metricas'],
    ['metrics', '/squad/metricas'],
    ['pulse', '/squad/metricas'],
    ['performance', '/squad/metricas?pergunta=desempenho'],
    ['paineis', '/squad/metricas?pergunta=papel'],
    ['dashboards', '/squad/metricas?pergunta=papel'],
    ['qualquer-coisa', '/squad'],
  ])('?tab=%s vai para %s', (tab, destination) => {
    expect(legacySquadRedirect({ tab })).toBe(destination);
  });

  it('?tab=metricas&view=desempenho mantém a visão, agora como pergunta', () => {
    expect(legacySquadRedirect({ tab: 'metricas', view: 'desempenho' })).toBe('/squad/metricas?pergunta=desempenho');
    expect(legacySquadRedirect({ tab: 'metricas', pergunta: 'trava' })).toBe('/squad/metricas?pergunta=trava');
  });

  it('preserva os outros parâmetros (sprint, papel) e solta o tab', () => {
    expect(legacySquadRedirect({ tab: 'cronograma', sprint: '10' })).toBe('/squad/cronograma?sprint=10');
    expect(legacySquadRedirect({ tab: 'paineis', papel: 'tech-lead' })).toBe('/squad/metricas?pergunta=papel&papel=tech-lead');
    expect(legacySquadRedirect({ tab: 'resumo', sprint: ['1', '2'] })).toBe('/squad?sprint=1&sprint=2');
  });

  it('?settings=1 abre as Configurações', () => {
    expect(legacySquadRedirect({ settings: '1' })).toBe('/squad/configuracoes/jira');
  });

  it('nunca devolve uma rota com ?tab= (sem laço)', () => {
    expect(legacySquadRedirect({ tab: 'resumo' })).not.toContain('tab=');
  });
});
