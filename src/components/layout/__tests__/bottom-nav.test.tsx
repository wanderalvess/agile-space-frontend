import { fireEvent, render, screen, within } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';

let lider = false;
vi.mock('next/navigation', () => ({ useRouter: () => ({ push: vi.fn() }), usePathname: () => '/' }));
vi.mock('../../../hooks/useIsLeader', () => ({ useIsLeader: () => lider }));
vi.mock('../../../hooks/useDesignatedAccess', () => ({ useIsDesignated: () => false }));
vi.mock('../ThemeToggle', () => ({ ThemeToggle: () => <button aria-label="Tema" /> }));

import { BottomNav } from '../BottomNav';
import { RITUAL_MODULE_KEYS, getModule, primaryNavFor, visibleModules } from '@/lib/modules-registry';

const abrir = (pathname: string, isAdmin = false) => render(<BottomNav active={primaryNavFor(pathname)} pathname={pathname} isAdmin={isAdmin} />);
const barra = () => screen.getByRole('navigation', { name: 'Barra inferior' });
const hrefs = () => within(screen.getByRole('dialog')).getAllByRole('link').map((a) => a.getAttribute('href'));

beforeEach(() => {
  lider = false;
});

describe('BottomNav', () => {
  it('traz cinco itens e marca onde a pessoa está', () => {
    abrir('/squad/metricas');
    expect(barra().textContent).toBe('InícioSquadRituaisMeu espaçoMenu');
    expect(barra().querySelectorAll('[aria-current="page"]')).toHaveLength(1);
    expect(within(barra()).getByRole('link', { name: 'Squad' }).getAttribute('aria-current')).toBe('page');
  });

  it('tela que não está na barra marca o Menu', () => {
    abrir('/devtools/regex-lab');
    expect(within(barra()).getByRole('button', { name: 'Menu' }).getAttribute('aria-current')).toBe('page');
  });

  it('Rituais abre os seis rituais', () => {
    abrir('/retro');
    fireEvent.click(within(barra()).getByRole('button', { name: 'Rituais' }));
    expect(hrefs()).toEqual(RITUAL_MODULE_KEYS.map((k) => getModule(k).href));
  });

  it.each([[false, false], [true, false], [true, true]])('barra e gavetas juntas levam a todos os módulos (liderança %s, admin %s)', (l, admin) => {
    lider = l;
    abrir('/', admin);
    const tudo = within(barra()).getAllByRole('link').map((a) => a.getAttribute('href'));
    tudo.push(...RITUAL_MODULE_KEYS.map((k) => getModule(k).href));
    fireEvent.click(within(barra()).getByRole('button', { name: 'Menu' }));
    tudo.push(...hrefs());
    expect([...tudo].sort()).toEqual(visibleModules(admin, l).map((m) => m.href).sort());
    expect(screen.getByRole('button', { name: 'Tema' })).toBeTruthy();
  });
});
