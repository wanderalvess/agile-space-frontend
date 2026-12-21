import { render, screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { SprintPhotoBody } from '../SprintPhotoSection';
import { changeLabel, hoursLabel, signedHours, totalsByType } from '@/lib/sprint-photo';
import type { SprintPhotoComparison } from '@/lib/sprint-photo';

const H = 3600;

const base: SprintPhotoComparison = {
  sprintId: '10', sprintName: 'Sprint 10', sprintStart: null, sprintEnd: null, active: true,
  startAt: '2026-12-14T12:00:00Z', endAt: '2026-12-18T20:00:00Z', endKind: 'FIM',
  start: { count: 3, estimateSec: 18 * H }, end: { count: 3, estimateSec: 22 * H },
  diff: {
    added: [{ key: 'A-4', title: 'Nova', type: 'Task', assignee: 'Ana', status: 'Done', estimateSec: 5 * H }],
    removed: [{ key: 'A-2', title: 'Saiu', type: 'Task', assignee: 'Ana', status: 'To Do', estimateSec: 4 * H }],
    changed: [{ key: 'A-1', title: 'Mudou', type: 'Task', assignee: 'Ana', fromSec: 6 * H, toSec: 9 * H }],
    addedSec: 5 * H, removedSec: 4 * H, changedNetSec: 3 * H,
    deliveredFromStart: { count: 2, estimateSec: 17 * H }, deliveredAdded: { count: 1, estimateSec: 5 * H },
  },
};

describe('foto da sprint: textos', () => {
  it('formata horas, diferenças e mudança de estimativa', () => {
    expect(hoursLabel(6 * H)).toBe('6 h');
    expect(hoursLabel(5400)).toBe('1,5 h');
    expect(hoursLabel(null)).toBe('sem estimativa');
    expect(signedHours(3 * H)).toBe('+3 h');
    expect(signedHours(-4 * H)).toBe('−4 h');
    expect(signedHours(0)).toBe('0 h');
    expect(changeLabel({ fromSec: 6 * H, toSec: 9 * H })).toBe('6 h → 9 h');
    expect(changeLabel({ fromSec: null, toSec: 3 * H })).toBe('sem estimativa → 3 h');
  });
});

describe('SprintPhotoBody', () => {
  it('mostra o que entrou, saiu e mudou, com as horas', () => {
    render(<SprintPhotoBody photo={base} />);
    expect(screen.getAllByText('Entraram').length).toBeGreaterThan(1);
    expect(screen.getAllByText('Saíram').length).toBeGreaterThan(1);
    expect(screen.getByText('Estimativa mudou')).toBeTruthy();
    expect(screen.getByText('6 h → 9 h')).toBeTruthy();
    expect(screen.getAllByText('+5 h').length).toBeGreaterThan(0);
    expect(screen.getAllByText('−4 h').length).toBeGreaterThan(0);
    expect(screen.getByText('A-1')).toBeTruthy();
  });

  it('sem diferença diz isso, em vez de mostrar zeros', () => {
    render(<SprintPhotoBody photo={{ ...base, diff: { ...base.diff!, added: [], removed: [], changed: [], addedSec: 0, removedSec: 0, changedNetSec: 0 } }} />);
    expect(screen.getByText(/Nada entrou, saiu nem mudou/)).toBeTruthy();
  });

  it('sprint encerrada sem foto do fim mostra só o início e avisa', () => {
    render(<SprintPhotoBody photo={{ ...base, endAt: null, endKind: null, end: null, diff: null }} />);
    expect(screen.getByText(/não tem foto do fim/)).toBeTruthy();
    expect(screen.queryByText('Entraram')).toBeNull();
  });

  it('na sprint em andamento compara com agora', () => {
    render(<SprintPhotoBody photo={{ ...base, endKind: 'AGORA' }} />);
    expect(screen.getByText(/^Agora/)).toBeTruthy();
  });
});

describe('por tipo', () => {
  it('agrupa itens e horas por tipo, maior total primeiro, e sem tipo ganha nome', () => {
    const r = totalsByType([
      { type: 'Task', estimateSec: 2 * H },
      { type: 'Bug', estimateSec: 4 * H },
      { type: 'Task', estimateSec: 3 * H },
      { type: null, estimateSec: null },
    ]);
    expect(r).toEqual([
      { type: 'Task', count: 2, estimateSec: 5 * H },
      { type: 'Bug', count: 1, estimateSec: 4 * H },
      { type: 'Sem tipo', count: 1, estimateSec: 0 },
    ]);
  });

  it('a foto mostra o que entrou e o que saiu por tipo', () => {
    render(<SprintPhotoBody photo={base} />);
    expect(screen.getByText('O que entrou, por tipo:')).toBeTruthy();
    expect(screen.getByText('O que saiu, por tipo:')).toBeTruthy();
    expect(screen.getAllByText(/Task 1 · 5 h/).length).toBeGreaterThan(0);
    expect(screen.getAllByText(/Task 1 · 4 h/).length).toBeGreaterThan(0);
  });

  it('sem ninguém que entrou, a linha de entrada não aparece', () => {
    render(<SprintPhotoBody photo={{ ...base, diff: { ...base.diff!, added: [], addedSec: 0 } }} />);
    expect(screen.queryByText('O que entrou, por tipo:')).toBeNull();
  });
});
