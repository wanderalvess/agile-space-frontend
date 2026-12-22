import { describe, expect, it } from 'vitest';
import { isSendOutdated } from '../jira-publish-api';

describe('isSendOutdated', () => {
  const sent = { status: 'DONE' as const, devHours: 10, qaHours: 4 };
  it('revotada depois do envio pede novo envio', () => {
    expect(isSendOutdated(sent, { devPoints: '16', qaPoints: '4' })).toBe(true);
    expect(isSendOutdated({ ...sent, qaHours: null }, { devPoints: '10', qaPoints: '2' })).toBe(true);
  });
  it('igual, com vírgula ou sem estimativa agora: não', () => {
    expect(isSendOutdated(sent, { devPoints: '10', qaPoints: '4h' })).toBe(false);
    expect(isSendOutdated({ ...sent, devHours: 1.5 }, { devPoints: '1,5', qaPoints: '4' })).toBe(false);
    expect(isSendOutdated({ ...sent, qaHours: null }, { devPoints: '10', qaPoints: '0' })).toBe(false);
    expect(isSendOutdated(sent, { devPoints: null, qaPoints: null })).toBe(false);
  });
  it('envio antigo (sem horas) ou com erro não acusa nada', () => {
    expect(isSendOutdated({ status: 'DONE' }, { devPoints: '8' })).toBe(false);
    expect(isSendOutdated({ ...sent, status: 'ERROR' }, { devPoints: '16' })).toBe(false);
  });
});
