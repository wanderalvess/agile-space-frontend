import { describe, expect, it } from 'vitest';
import {
  CURRENT_SPRINT,
  HUB_TABS,
  buildSprintChoices,
  defaultSyncJql,
  hubHref,
  resolveHubLocation,
  resolveSyncJql,
  selectedSprintValue,
  sprintSelectorVisible,
  SQUAD_SUMMARY_HREF,
} from '../squad-hub';

describe('abas do hub por rota', () => {
  it('tem as quatro abas do hub, com Resumo primeiro', () => {
    expect(HUB_TABS.map((t) => t.id)).toEqual(['resumo', 'quadro', 'cronograma', 'metricas']);
    expect(HUB_TABS[0].label).toBe('Resumo');
  });

  it('sem ?tab= ou com valor desconhecido abre o Resumo', () => {
    expect(resolveHubLocation(undefined).tab).toBe('resumo');
    expect(resolveHubLocation(null).tab).toBe('resumo');
    expect(resolveHubLocation('').tab).toBe('resumo');
    expect(resolveHubLocation('qualquer-coisa').tab).toBe('resumo');
  });

  it('aceita cada aba pelo próprio nome, sem diferença de caixa', () => {
    expect(resolveHubLocation('quadro').tab).toBe('quadro');
    expect(resolveHubLocation('Cronograma').tab).toBe('cronograma');
    expect(resolveHubLocation('metricas').tab).toBe('metricas');
  });

  it('atalhos antigos continuam valendo; Painéis agora é uma visão das Métricas', () => {
    expect(resolveHubLocation('overview').tab).toBe('resumo');
    expect(resolveHubLocation('painel').tab).toBe('resumo');
    expect(resolveHubLocation('board').tab).toBe('quadro');
    expect(resolveHubLocation('plans').tab).toBe('cronograma');
    expect(resolveHubLocation('metrics').tab).toBe('metricas');
    expect(resolveHubLocation('dashboards')).toEqual({ tab: 'metricas', metricsView: 'paineis', question: 'papel' });
    expect(resolveHubLocation('paineis')).toEqual({ tab: 'metricas', metricsView: 'paineis', question: 'papel' });
  });

  it('?tab=pulse e ?tab=performance caem em Métricas, cada um na sua visão', () => {
    expect(resolveHubLocation('pulse')).toEqual({ tab: 'metricas', metricsView: 'sprint', question: 'sprint' });
    expect(resolveHubLocation('performance')).toEqual({ tab: 'metricas', metricsView: 'desempenho', question: 'desempenho' });
  });

  it('?view= antigo abre a pergunta equivalente das Métricas', () => {
    expect(resolveHubLocation('metricas', 'desempenho').question).toBe('desempenho');
    expect(resolveHubLocation('metricas', 'paineis').question).toBe('papel');
    expect(resolveHubLocation('metricas', 'outra').question).toBe('sprint');
  });

  it('?pergunta= escolhe a pergunta e vale mais que o ?view= antigo', () => {
    expect(resolveHubLocation('metricas', null, 'trava').question).toBe('trava');
    expect(resolveHubLocation('metricas', 'desempenho', 'tempo').question).toBe('tempo');
    expect(resolveHubLocation('metricas', null, 'inexistente').question).toBe('sprint');
  });

  it('monta o caminho de cada aba, em português e sem query', () => {
    expect(hubHref('resumo')).toBe('/squad');
    expect(hubHref('quadro')).toBe('/squad/quadro');
    expect(hubHref('cronograma')).toBe('/squad/cronograma');
    expect(hubHref('metricas')).toBe('/squad/metricas');
    expect(hubHref('metricas', { question: 'desempenho' })).toBe('/squad/metricas?pergunta=desempenho');
    expect(hubHref('metricas', { question: 'papel', papel: 'member' })).toBe('/squad/metricas?pergunta=papel&papel=member');
    expect(hubHref('metricas', { question: 'sprint' })).toBe('/squad/metricas');
    expect(hubHref('quadro', { question: 'desempenho' })).toBe('/squad/quadro');
  });

  it('o resumo é o próprio /squad', () => {
    expect(SQUAD_SUMMARY_HREF).toBe('/squad');
  });
});

describe('seletor de sprint do cabeçalho', () => {
  it('aparece no Resumo, no Cronograma e nas Métricas da sprint, mas não no Quadro, nem no Desempenho nem nos Painéis das Métricas', () => {
    expect(sprintSelectorVisible({ tab: 'resumo', metricsView: 'sprint', question: 'sprint' })).toBe(true);
    expect(sprintSelectorVisible({ tab: 'cronograma', metricsView: 'sprint', question: 'sprint' })).toBe(true);
    expect(sprintSelectorVisible({ tab: 'metricas', metricsView: 'sprint', question: 'sprint' })).toBe(false);
    expect(sprintSelectorVisible({ tab: 'metricas', metricsView: 'desempenho', question: 'desempenho' })).toBe(false);
    expect(sprintSelectorVisible({ tab: 'quadro', metricsView: 'sprint', question: 'sprint' })).toBe(false);
    expect(sprintSelectorVisible({ tab: 'metricas', metricsView: 'paineis', question: 'papel' })).toBe(false);
  });

  const fmt = (iso: string) => iso.slice(0, 10);

  it('usa o histórico da configuração, com a data de encerramento', () => {
    const choices = buildSprintChoices({
      currentLabel: 'Sprint atual',
      history: [{ sprintId: '10', sprintName: 'Sprint 10', closedAt: '2026-09-01T00:00:00Z' }, { sprintId: '9' }],
      formatDate: fmt,
      issueSprints: [{ value: 'x', label: 'ignorada' }],
    });
    expect(choices).toEqual([
      { value: CURRENT_SPRINT, label: 'Sprint atual' },
      { value: '10', label: 'Sprint 10 (2026-09-01)' },
      { value: '9', label: 'Sprint 9' },
    ]);
  });

  it('sem histórico usa as sprints vistas nas issues', () => {
    const choices = buildSprintChoices({
      currentLabel: 'Sprint 11 (atual)',
      history: [],
      formatDate: fmt,
      issueSprints: [{ value: 'current', label: 'atual' }, { value: '10', label: 'Sprint 10' }],
    });
    expect(choices).toEqual([{ value: CURRENT_SPRINT, label: 'Sprint 11 (atual)' }, { value: '10', label: 'Sprint 10' }]);
  });

  it('sem nada além da atual não há o que escolher', () => {
    expect(buildSprintChoices({ currentLabel: 'a', history: [], formatDate: fmt, issueSprints: [] })).toEqual([]);
    expect(buildSprintChoices({ currentLabel: 'a', history: [], formatDate: fmt, issueSprints: [{ value: 'current', label: 'a' }] })).toEqual([]);
  });

  it('o valor marcado vem da store, do hook ou cai na atual', () => {
    const choices = [{ value: CURRENT_SPRINT, label: 'a' }, { value: '10', label: 'b' }];
    expect(selectedSprintValue(choices, '10', 'current')).toBe('10');
    expect(selectedSprintValue(choices, null, '10')).toBe('10');
    expect(selectedSprintValue(choices, null, 'current')).toBe(CURRENT_SPRINT);
    expect(selectedSprintValue(choices, '99', 'current')).toBe(CURRENT_SPRINT);
  });
});

describe('JQL da configuração da squad', () => {
  it('gera o padrão do projeto', () => {
    expect(defaultSyncJql('ABC')).toBe('project = "ABC" AND sprint in openSprints()');
  });
  it('sem JQL gravada usa o padrão', () => {
    expect(resolveSyncJql(undefined, 'ABC')).toBe(defaultSyncJql('ABC'));
    expect(resolveSyncJql('   ', 'ABC')).toBe(defaultSyncJql('ABC'));
  });
  it('mantém a JQL gravada do mesmo projeto, com ou sem aspas', () => {
    expect(resolveSyncJql('project = ABC AND labels = x', 'abc')).toBe('project = ABC AND labels = x');
    expect(resolveSyncJql('project = "ABC" AND sprint in openSprints()', 'ABC')).toBe('project = "ABC" AND sprint in openSprints()');
  });
  it('JQL gravada para outro projeto volta ao padrão do projeto atual (sem nome de squad fixo no código)', () => {
    expect(resolveSyncJql('project = MISSI AND sprint in openSprints()', 'XYZ')).toBe(defaultSyncJql('XYZ'));
    expect(resolveSyncJql('project = "MISSI" AND sprint in openSprints()', 'MISSI')).toBe('project = "MISSI" AND sprint in openSprints()');
  });
  it('JQL sem "project =" é mantida', () => {
    expect(resolveSyncJql('assignee = currentUser()', 'XYZ')).toBe('assignee = currentUser()');
  });
});
