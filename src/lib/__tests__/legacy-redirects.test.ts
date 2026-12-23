import { describe, expect, it } from 'vitest';
import nextConfig from '../../../next.config';
import { LEGACY_REDIRECTS } from '../legacy-redirects';
import { CONFIG_SECTIONS, PESSOAS_SECTIONS, SQUAD_AREAS } from '../squad-areas';

const rule = (source: string) => LEGACY_REDIRECTS.find((r) => r.source === source);

describe('redirects das rotas antigas', () => {
  it('/painel vira o Resumo da squad, permanente (308)', () => {
    expect(rule('/painel')).toEqual({ source: '/painel', destination: '/squad', permanent: true });
  });

  it('/dashboards e tudo que vem depois caem nos painéis por papel, dentro das Métricas', () => {
    expect(rule('/dashboards/:path*')?.destination).toBe('/squad/metricas?pergunta=papel');
  });

  it('/projects vai para a administração', () => {
    expect(rule('/projects')?.destination).toBe('/admin?tab=jira');
  });

  it('todo destino de /squad cai numa rota que existe', () => {
    const known = new Set(SQUAD_AREAS.map((a) => a.href));
    for (const r of LEGACY_REDIRECTS.filter((x) => x.destination.startsWith('/squad'))) {
      const path = new URL(r.destination, 'http://x').pathname;
      const inside = known.has(path) || [...PESSOAS_SECTIONS, ...CONFIG_SECTIONS].some((s) => s.href === path);
      expect(inside, r.destination).toBe(true);
    }
  });

  it('o next.config publica exatamente essas regras', async () => {
    const [capa, ...resto] = (await nextConfig.redirects?.()) ?? [];
    expect(resto).toEqual(LEGACY_REDIRECTS);
    // A foto de capa mudou de nome: o endereço antigo, gravado em Reviews, leva à nova.
    expect(capa).toMatchObject({ destination: '/showcase/fundo-sede.webp', permanent: false });
  });

  it('nenhuma regra é permanente sem destino nem laço (origem diferente do destino)', () => {
    for (const r of LEGACY_REDIRECTS) {
      expect(r.destination.startsWith('/')).toBe(true);
      expect(r.destination.split('?')[0]).not.toBe(r.source.split('/:')[0]);
    }
  });
});
