import { describe, it, expect } from 'vitest';
import {
  DEFAULT_ROOM_SETTINGS,
  computeTopicTiming,
  computeSessionBreakdown,
  resolveTshirtHours,
  mapJiraTypeToIssueType,
  getParticipantCategory,
  canParticipantVote,
  calculateRoleEfforts,
  checkConsensus,
  isEstimateVote,
  roundEstimate,
  isParticipantOnline,
  isParticipantPresent,
  formatBaselineDisplay,
  formatRoleForCopy,
} from '../poker-utils';
import { Issue, VotingRound, Vote, Participant, GlobalRole } from '../types';

describe('poker-utils - Regras de Negócio e Cálculos do Planning Poker', () => {

  describe('Configurações padrão de sala (DEFAULT_ROOM_SETTINGS)', () => {
    it('deve ter métricas de tempo, distribuição e velocidade ligadas por padrão', () => {
      expect(DEFAULT_ROOM_SETTINGS.perTopicTime).toBe(true);
      expect(DEFAULT_ROOM_SETTINGS.showDistribution).toBe(true);
      expect(DEFAULT_ROOM_SETTINGS.showVelocity).toBe(true);
      expect(DEFAULT_ROOM_SETTINGS.decisionNotes).toBe(true);
    });
  });

  describe('Cálculo de Horas por Camisetas (resolveTshirtHours)', () => {
    const equivalents = {
      PP: { value: 2, unit: 'hora' as const },
      P: { value: 4, unit: 'hora' as const },
      M: { value: 8, unit: 'hora' as const },
      G: { value: 2, unit: 'dia' as const }, // 2 dias = 16h (8h/dia)
      GG: { value: 3, unit: 'dia' as const }, // 3 dias = 24h
    };

    it('deve converter tamanhos com unidade em horas corretamente', () => {
      expect(resolveTshirtHours('PP', equivalents)).toBe(2);
      expect(resolveTshirtHours('P', equivalents)).toBe(4);
      expect(resolveTshirtHours('M', equivalents)).toBe(8);
    });

    it('deve converter tamanhos com unidade em dias multiplicando por 8 horas', () => {
      expect(resolveTshirtHours('G', equivalents)).toBe(16);
      expect(resolveTshirtHours('GG', equivalents)).toBe(24);
    });

    it('deve retornar NaN para valores sem equivalência ou votos especiais', () => {
      expect(Number.isNaN(resolveTshirtHours('?', equivalents))).toBe(true);
      expect(Number.isNaN(resolveTshirtHours('☕', equivalents))).toBe(true);
      expect(Number.isNaN(resolveTshirtHours('XG', equivalents))).toBe(true);
    });
  });

  describe('Mapeamento de tipos Jira para IssueType interno (mapJiraTypeToIssueType)', () => {
    it('deve mapear defeitos e bugs para qa', () => {
      expect(mapJiraTypeToIssueType('Bug')).toBe('qa');
      expect(mapJiraTypeToIssueType('Defect')).toBe('qa');
    });

    it('deve mapear UI/UX e Design para design', () => {
      expect(mapJiraTypeToIssueType('UX Design')).toBe('design');
      expect(mapJiraTypeToIssueType('Interface UI')).toBe('design');
    });

    it('deve mapear Histórias, Tarefas e Sub-tarefas para dev', () => {
      expect(mapJiraTypeToIssueType('Story')).toBe('dev');
      expect(mapJiraTypeToIssueType('História')).toBe('dev');
      expect(mapJiraTypeToIssueType('Task')).toBe('dev');
      expect(mapJiraTypeToIssueType('Sub-tarefa')).toBe('dev');
    });

    it('deve retornar other para tipos não mapeados ou vazios', () => {
      expect(mapJiraTypeToIssueType(undefined)).toBe('other');
      expect(mapJiraTypeToIssueType('Documentação')).toBe('other');
    });
  });

  describe('Categorização de Participantes (getParticipantCategory)', () => {
    it('deve retornar null para espectadores', () => {
      expect(getParticipantCategory({ role: 'spectator', globalRole: 'Developer' })).toBeNull();
    });

    it('deve reconhecer funções técnicas primárias via globalRole', () => {
      expect(getParticipantCategory({ role: 'dev', globalRole: 'Developer' })).toBe('Developer');
      expect(getParticipantCategory({ role: 'dev', globalRole: 'Desenvolvedor Backend' as GlobalRole })).toBe('Developer');
      expect(getParticipantCategory({ role: 'qa', globalRole: 'QA' })).toBe('QA');
      expect(getParticipantCategory({ role: 'qa', globalRole: 'Analista de QA Sênior' as GlobalRole })).toBe('QA');
      expect(getParticipantCategory({ role: 'dev', globalRole: 'UI-UX Specialist' as GlobalRole })).toBe('UX');
    });

    it('reconhece os dois nomes de cada função (o canônico e a grafia antiga) como a mesma categoria', () => {
      expect(getParticipantCategory({ role: 'organizador', globalRole: 'Desenvolvedor(a)' })).toBe('Developer');
      expect(getParticipantCategory({ role: 'organizador', globalRole: 'Developer' as GlobalRole })).toBe('Developer');
      expect(getParticipantCategory({ role: 'organizador', globalRole: ' dev ' as GlobalRole })).toBe('Developer');
      expect(getParticipantCategory({ role: 'organizador', globalRole: 'Analista de QA' })).toBe('QA');
      expect(getParticipantCategory({ role: 'organizador', globalRole: 'QA' as GlobalRole })).toBe('QA');
      expect(getParticipantCategory({ role: 'organizador', globalRole: 'Quality Assurance' as GlobalRole })).toBe('QA');
    });

    it('deve reconhecer papéis de gestão e observação', () => {
      expect(getParticipantCategory({ role: 'organizador', globalRole: 'Scrum Master' })).toBe('Management');
      expect(getParticipantCategory({ role: 'organizador', globalRole: 'Product Owner' })).toBe('Management');
      expect(getParticipantCategory({ role: 'organizador', globalRole: 'Tech Lead' })).toBe('Management');
    });

    it('deve usar fallback do role da sala quando globalRole não estiver preenchido', () => {
      expect(getParticipantCategory({ role: 'dev' })).toBe('Developer');
      expect(getParticipantCategory({ role: 'qa' })).toBe('QA');
      expect(getParticipantCategory({ role: 'organizador' })).toBe('Management');
    });
  });

  describe('Permissão de Voto (canParticipantVote)', () => {
    it('espectador nunca pode votar', () => {
      expect(canParticipantVote({ role: 'spectator' })).toBe(false);
    });

    it('outros cargos só votam se o facilitador os incluir em "Quem vota"', () => {
      const pm = { role: 'organizador' as const, globalRole: 'Product Owner' as const };
      expect(canParticipantVote(pm)).toBe(false);
      expect(canParticipantVote(pm, ['Developer', 'Product Owner'])).toBe(true);
    });

    it('por padrão, desenvolvedores e QAs (pelo cargo) votam', () => {
      expect(canParticipantVote({ role: 'dev', globalRole: 'Developer' })).toBe(true);
      expect(canParticipantVote({ role: 'qa', globalRole: 'QA' })).toBe(true);
    });

    it('sem cargo, observa mesmo com role dev ou qa', () => {
      expect(canParticipantVote({ role: 'dev' })).toBe(false);
      expect(canParticipantVote({ role: 'qa' })).toBe(false);
    });
  });

  describe('Detecção de Consenso (checkConsensus)', () => {
    it('"?" , café e voto mascarado não são consenso', () => {
      const all = (value: string) => [{ participantId: 'a', value }, { participantId: 'b', value }] as Vote[];
      for (const v of ['?', '☕', '*']) {
        expect(isEstimateVote(v)).toBe(false);
        expect(checkConsensus(all(v))).toBe(false);
      }
      expect(checkConsensus(all('0'))).toBe(true);
    });

    it('arredondar para a carta respeita as horas máximas da sala', () => {
      expect(roundEstimate(20, 'deck', 'hours', 24)).toBeLessThanOrEqual(24);
      expect(roundEstimate(23, 'deck', 'hours', 24)).toBe(24);
    });

    it('revotada soma as duas rodadas, sem o intervalo em que a tarefa ficou adiada', () => {
      const round = (issueId: string, timestamp: string) => ({ id: timestamp, issueId, topic: issueId, timestamp, votes: [] }) as unknown as VotingRound;
      const issues = [{ id: 'A', title: 'A', status: 'completed' }, { id: 'B', title: 'B', status: 'completed' }] as Issue[];
      const t = computeTopicTiming([round('A', '2026-10-14T10:10:00Z'), round('B', '2026-10-14T10:15:00Z'), round('A', '2026-10-14T10:18:00Z')], issues, '2026-10-14T10:00:00Z');
      const mins = Object.fromEntries(t.map((x) => [x.title, Math.round(x.mins)]));
      expect(mins).toEqual({ A: 13, B: 5 });
    });

    it('deve retornar falso se houver menos de 2 votos', () => {
      expect(checkConsensus([])).toBe(false);
      expect(checkConsensus([{ participantId: '1', value: '5' } as Vote])).toBe(false);
    });

    it('deve retornar verdadeiro quando todos os votos forem idênticos', () => {
      const votes: Vote[] = [
        { participantId: '1', value: '5' } as Vote,
        { participantId: '2', value: '5' } as Vote,
        { participantId: '3', value: '5' } as Vote,
      ];
      expect(checkConsensus(votes)).toBe(true);
    });

    it('deve retornar falso quando houver divergência entre os votos', () => {
      const votes: Vote[] = [
        { participantId: '1', value: '5' } as Vote,
        { participantId: '2', value: '8' } as Vote,
      ];
      expect(checkConsensus(votes)).toBe(false);
    });
  });

  describe('Cálculo de Esforço por Papel (calculateRoleEfforts)', () => {
    const participants: Participant[] = [
      { id: 'dev1', nickname: 'Dev 1', role: 'dev', globalRole: 'Developer' } as Participant,
      { id: 'dev2', nickname: 'Dev 2', role: 'dev', globalRole: 'Developer' } as Participant,
      { id: 'qa1', nickname: 'QA 1', role: 'qa', globalRole: 'QA' } as Participant,
      { id: 'sm1', nickname: 'SM 1', role: 'organizador', globalRole: 'Scrum Master' } as Participant,
    ];

    it('deve calcular médias por categoria ignorando gestão', () => {
      const votes: Vote[] = [
        { participantId: 'dev1', value: '3' } as Vote,
        { participantId: 'dev2', value: '5' } as Vote, // Média dev = ceil(8/2) = 4
        { participantId: 'qa1', value: '2' } as Vote,   // Média QA = 2
        { participantId: 'sm1', value: '13' } as Vote,  // Gestão ignorada
      ];

      const result = calculateRoleEfforts(votes, participants, 'fibonacci');

      expect(result.devPoints).toBe('4');
      expect(result.qaPoints).toBe('2');
      expect(result.totalPoints).toBe('6'); // 4 + 2
    });
  });

  describe('Verificação de Presença Online (isParticipantOnline)', () => {
    const now = 1700000000000;

    it('deve considerar online se o heartbeat ocorreu a menos de 60 segundos', () => {
      const participant = { lastSeen: new Date(now - 30_000).toISOString() };
      expect(isParticipantOnline(participant, now)).toBe(true);
    });

    it('deve considerar offline se o heartbeat ocorreu a mais de 60 segundos', () => {
      const participant = { lastSeen: new Date(now - 65_000).toISOString() };
      expect(isParticipantOnline(participant, now)).toBe(false);
    });

    it('deve tolerar participante sem lastSeen tratando como online', () => {
      expect(isParticipantOnline({}, now)).toBe(true);
    });
  });

  describe('Presença com o WebSocket (isParticipantPresent)', () => {
    const now = 1700000000000;
    const stale = { id: 'a', lastSeen: new Date(now - 120_000).toISOString() };
    const fresh = { id: 'b', lastSeen: new Date(now - 5_000).toISOString() };

    it('sem presença do servidor (null/undefined) vale o heartbeat, como sempre foi', () => {
      expect(isParticipantPresent(stale, now, null)).toBe(false);
      expect(isParticipantPresent(fresh, now, null)).toBe(true);
      expect(isParticipantPresent(stale, now)).toBe(false);
      expect(isParticipantPresent({ id: 'c' }, now, null)).toBe(true);
    });

    it('com presença do servidor ela manda: saiu da sala = offline mesmo com heartbeat recente', () => {
      const online = new Set(['a']);
      expect(isParticipantPresent(fresh, now, online)).toBe(false);
      expect(isParticipantPresent(stale, now, online)).toBe(true);
      expect(isParticipantPresent({ id: 'c' }, now, online)).toBe(false);
    });
  });

  describe('Consolidação da Sessão (computeSessionBreakdown)', () => {
    it('deve categorizar honestamente tarefas estimadas, puladas, canceladas e intocadas', () => {
      const issues: Issue[] = [
        { id: 'i1', title: 'Item 1', status: 'completed' } as Issue,
        { id: 'i2', title: 'Item 2', status: 'completed' } as Issue,
        { id: 'i3', title: 'Item 3', status: 'completed', skipped: true } as Issue,
        { id: 'i4', title: 'Item 4', status: 'pending', parked: true } as Issue,
        { id: 'i5', title: 'Item 5', status: 'pending' } as Issue,
        { id: 'i6', title: 'Item 6', status: 'completed', cancelled: true } as Issue,
      ];

      const rounds: VotingRound[] = [
        { id: 'r1', issueId: 'i1', votes: [{ participantId: 'p1', value: '5' } as Vote] } as VotingRound,
        { id: 'r2', issueId: 'i2', votes: [{ participantId: 'p1', value: '3' } as Vote] } as VotingRound,
      ];

      const breakdown = computeSessionBreakdown(issues, rounds);

      expect(breakdown.total).toBe(6);
      expect(breakdown.estimated).toBe(2);
      expect(breakdown.discussed).toBe(2);
      expect(breakdown.skipped).toBe(1);
      expect(breakdown.cancelled).toBe(1);
      expect(breakdown.parked).toBe(1);
      expect(breakdown.untouched).toBe(2);
    });
  });

  describe('Formatação de Exibição (formatBaselineDisplay / formatRoleForCopy)', () => {
    it('deve formatar baseline com sufixos corretos', () => {
      expect(formatBaselineDisplay('5', 'fibonacci')).toBe('5 SP');
      expect(formatBaselineDisplay('8', 'hours')).toBe('8h');
      expect(formatBaselineDisplay('M', 'tshirt')).toBe('M');
      expect(formatBaselineDisplay('', 'fibonacci')).toBe('—');
    });

    it('deve formatar papel técnico para rótulo curto', () => {
      expect(formatRoleForCopy('Developer')).toBe('DEV');
      expect(formatRoleForCopy('QA')).toBe('QA');
      expect(formatRoleForCopy('UX')).toBe('UX');
    });
  });
});
