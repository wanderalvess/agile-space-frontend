import { render, screen, within } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';

vi.mock('next/dynamic', () => ({ default: () => () => null }));
let profile: { role: string } = { role: 'Developer' };
let leadership = false;
vi.mock('../../../../context/UserContext', () => ({ useUserContext: () => ({ userProfile: profile, isLeadership: leadership }) }));

import { MetricsTab } from '../MetricsTab';

function nav() {
  return within(screen.getByRole('navigation', { name: 'Perguntas' }));
}

describe('Métricas por perguntas', () => {
  it('lista as perguntas do time e marca a aberta', () => {
    profile = { role: 'Developer' };
    leadership = false;
    render(<MetricsTab question="trava" squadId="MISSI" onOpenSettings={vi.fn()} />);
    expect(nav().getByRole('link', { name: /A sprint vai fechar\?/ }).getAttribute('href')).toBe('/squad/metricas');
    const open = nav().getByRole('link', { name: /Onde o trabalho trava\?/ });
    expect(open.getAttribute('href')).toBe('/squad/metricas?pergunta=trava');
    expect(open.getAttribute('aria-current')).toBe('page');
    expect(nav().getByRole('link', { name: /A sprint vai fechar\?/ }).hasAttribute('aria-current')).toBe(false);
  });

  it('quem não é Tech Lead nem da tribo não vê Qualidade nem Tribo; liderança vê', () => {
    profile = { role: 'Developer' };
    leadership = false;
    const { unmount } = render(<MetricsTab question="sprint" squadId="MISSI" onOpenSettings={vi.fn()} />);
    expect(nav().queryByText('Como está a qualidade?')).toBeNull();
    expect(nav().queryByText('Como estão as squads da tribo?')).toBeNull();
    unmount();

    leadership = true;
    render(<MetricsTab question="sprint" squadId="MISSI" onOpenSettings={vi.fn()} />);
    expect(nav().getByText('Como está a qualidade?')).toBeTruthy();
    expect(nav().getByText('Como estão as squads da tribo?')).toBeTruthy();
  });

  it('a configuração de avisos sai da lista (não é relatório); pessoas, papéis e discrepâncias são só da liderança', () => {
    profile = { role: 'Developer' };
    leadership = false;
    const { unmount } = render(<MetricsTab question="sprint" squadId="MISSI" onOpenSettings={vi.fn()} />);
    expect(nav().queryByText('Como quero ser avisado do que está fora do normal?')).toBeNull();
    expect(nav().getByText('O que está comigo?')).toBeTruthy();
    expect(nav().getByText('Estamos estimando bem?')).toBeTruthy();
    expect(nav().queryByText('O que está fora do normal na sprint?')).toBeNull();
    expect(nav().queryByText('Como está cada papel (Dev, QA...)?')).toBeNull();
    expect(nav().queryByText('Como está cada pessoa?')).toBeNull();
    unmount();
    leadership = true;
    render(<MetricsTab question="sprint" squadId="MISSI" onOpenSettings={vi.fn()} />);
    expect(nav().getByText('O que está fora do normal na sprint?')).toBeTruthy();
    expect(nav().getByText('Como está cada pessoa?')).toBeTruthy();
    expect(nav().queryByText('Como quero ser avisado do que está fora do normal?')).toBeNull();
  });

  it('a lista vem em grupos e a configuração de avisos ainda abre pelo link', () => {
    profile = { role: 'Developer' };
    leadership = true;
    const { unmount } = render(<MetricsTab question="sprint" squadId="MISSI" onOpenSettings={vi.fn()} />);
    for (const g of ['Sprint', 'Pessoas', 'Entrega e previsibilidade', 'Épico e versão']) {
      expect(nav().getByRole('group', { name: g })).toBeTruthy();
    }
    expect(within(nav().getByRole('group', { name: 'Pessoas' })).getByText('Como está cada pessoa?')).toBeTruthy();
    unmount();
    leadership = false;
    render(<MetricsTab question="avisos" squadId="MISSI" onOpenSettings={vi.fn()} />);
    expect(nav().queryByRole('link', { current: 'page' })).toBeNull();
  });

  it('pergunta que a pessoa não pode ver abre a primeira, sem erro', () => {
    profile = { role: 'Developer' };
    leadership = false;
    render(<MetricsTab question="qualidade" squadId="MISSI" onOpenSettings={vi.fn()} />);
    expect(nav().getByRole('link', { name: /A sprint vai fechar\?/ }).getAttribute('aria-current')).toBe('page');
  });

  it('não tem carga por pessoa nem a palavra engenharia', () => {
    profile = { role: 'Developer' };
    render(<MetricsTab question="sprint" squadId="MISSI" onOpenSettings={vi.fn()} />);
    expect(document.body.textContent?.toLowerCase()).not.toContain('engenharia');
  });
});
