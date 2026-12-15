import { beforeEach, describe, expect, it, vi } from 'vitest';

const redirect = vi.fn();
vi.mock('next/navigation', () => ({ redirect: (...a: unknown[]) => redirect(...a) }));

import Index from '../page';
import AgileMaster from '../agile-master/page';
import Custom from '../custom/page';
import Member from '../member/page';
import PeopleLead from '../people-lead/page';
import ProductOwner from '../product-owner/page';
import TechLead from '../tech-lead/page';
import TribeLevel from '../tribe-level/page';
import { getPanelsUrl } from '../../../../lib/dashboard-roles';

beforeEach(() => redirect.mockReset());

// As rotas antigas viram atalhos para perguntas das Métricas.
describe('rotas antigas /squad/dashboards/*', () => {
  it('o índice abre o painel do próprio papel', () => {
    Index();
    expect(redirect).toHaveBeenCalledWith('/squad/metricas?pergunta=papel');
    expect(getPanelsUrl()).toBe('/squad/metricas?pergunta=papel');
  });

  it.each([
    ['agile-master', AgileMaster],
    ['custom', Custom],
    ['member', Member],
    ['people-lead', PeopleLead],
    ['product-owner', ProductOwner],
  ] as const)('/squad/dashboards/%s -> pergunta dos painéis por papel, na aba do papel', (slug, Page) => {
    Page();
    expect(redirect).toHaveBeenCalledWith(`/squad/metricas?pergunta=papel&papel=${slug}`);
    expect(getPanelsUrl(slug)).toBe(`/squad/metricas?pergunta=papel&papel=${slug}`);
  });

  it('Tech Lead e Tribo viram as perguntas de qualidade e da tribo', () => {
    TechLead();
    expect(redirect).toHaveBeenLastCalledWith('/squad/metricas?pergunta=qualidade');
    TribeLevel();
    expect(redirect).toHaveBeenLastCalledWith('/squad/metricas?pergunta=tribo');
    expect(getPanelsUrl('tech-lead')).toBe('/squad/metricas?pergunta=qualidade');
    expect(getPanelsUrl('tribe-level')).toBe('/squad/metricas?pergunta=tribo');
  });
});
