import { forwardRef } from 'react';
import { Users } from 'lucide-react';
import { cena, encaixarTitulo, PALETAS, type EscolhasDaImagem } from '@/lib/nosso-ano-imagem';

export interface NumeroDaImagem { id: string; valor: number; rotulo: string }

interface Props {
  ano: number;
  squad: string;
  escolhas: EscolhasDaImagem;
  numeros: NumeroDaImagem[];
  /** data: URL, só na memória do navegador. */
  foto?: string | null;
}

/**
 * A imagem em tamanho real (1080 x 1080 ou 1080 x 1920). Estilo todo inline: é este elemento que vira PNG.
 * Nunca leva nome de pessoa nem frase do time, porque sai do portal.
 */
export const ImagemDoAno = forwardRef<HTMLDivElement, Props>(function ImagemDoAno({ ano, squad, escolhas, numeros, foto }, ref) {
  const { fundo, emPe: v, modo } = escolhas;
  const p = PALETAS[escolhas.paleta];
  const H = v ? 1920 : 1080;
  const { linhas, tamanho } = encaixarTitulo(escolhas.titulo.trim() || `Nosso ${ano}`, v);
  const a4 = String(ano);
  const gigantes = fundo !== 'gigante' ? [] : v
    ? [{ txt: a4.slice(0, 2), tam: 760, topo: 40, cor: p.f2 }, { txt: a4.slice(2), tam: 760, topo: 1350, cor: p.a }]
    : [{ txt: a4, tam: 470, topo: 716, cor: p.f2 }];
  const titulo = 'var(--font-outfit), sans-serif';
  return (
    <div ref={ref} style={{ position: 'relative', width: 1080, height: H, overflow: 'hidden', background: p.bg, color: p.t, fontFamily: 'var(--font-inter), sans-serif' }}>
      <svg aria-hidden="true" viewBox={`0 0 1080 ${H}`} width={1080} height={H} style={{ position: 'absolute', inset: 0 }}>
        {cena(fundo, p, v).map((c, i) => <path key={i} d={c.d} fill={c.f} stroke={c.s} strokeWidth={c.w} strokeLinecap="round" strokeLinejoin="round" />)}
      </svg>
      {gigantes.map((g) => (
        <div key={g.txt + g.topo} aria-hidden="true" style={{ position: 'absolute', left: 0, right: 0, top: g.topo, textAlign: 'center', whiteSpace: 'nowrap', fontFamily: titulo, fontWeight: 800, fontSize: g.tam, lineHeight: 0.8, letterSpacing: '-0.04em', color: g.cor }}>{g.txt}</div>
      ))}
      {fundo === 'foto' && (
        <div style={{ position: 'absolute', left: 0, right: 0, top: v ? 0 : 700, height: v ? 940 : 380, display: 'flex', flexDirection: 'column', gap: 14, alignItems: 'center', justifyContent: 'center', background: p.f1, fontSize: 34, fontWeight: 600 }}>
          {foto
            // eslint-disable-next-line @next/next/no-img-element -- data: URL montada no aparelho; o otimizador do Next não se aplica
            ? <img src={foto} alt="" style={{ width: '100%', height: '100%', objectFit: 'cover' }} />
            : <><Users size={96} strokeWidth={1.5} aria-hidden="true" />Foto do time</>}
        </div>
      )}
      <div style={{ position: 'absolute', left: 72, right: 72, top: v ? (fundo === 'foto' ? 1010 : 690) : 76, display: 'flex', flexDirection: 'column' }}>
        <div style={{ fontFamily: titulo, fontWeight: 800, fontSize: tamanho, lineHeight: 1, letterSpacing: '-0.03em' }}>{linhas.map((l, i) => <div key={i} style={{ whiteSpace: 'nowrap' }}>{l}</div>)}</div>
        <div style={{ marginTop: 22, maxWidth: v ? 936 : 620, fontSize: squad.length > 26 ? 34 : 42, lineHeight: 1.2, fontWeight: 600 }}>{squad}</div>
        {modo === 'numeros' && numeros.length > 0 && (
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(3, minmax(0, 1fr))', gap: 32, marginTop: 44 }}>
            {numeros.map((n) => (
              <div key={n.id} style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
                <div style={{ fontFamily: titulo, fontWeight: 800, fontSize: n.valor > 9999 ? 84 : 108, lineHeight: 0.95, letterSpacing: '-3px', color: p.a }}>{n.valor.toLocaleString('pt-BR')}</div>
                <div style={{ fontSize: 31, lineHeight: 1.25 }}>{n.rotulo}</div>
              </div>
            ))}
          </div>
        )}
        {modo === 'frase' && escolhas.frase.trim() && <div style={{ marginTop: 40, maxWidth: 920, fontFamily: titulo, fontWeight: 600, fontSize: 50, lineHeight: 1.2, overflowWrap: 'anywhere', color: p.a }}>{escolhas.frase.trim()}</div>}
      </div>
    </div>
  );
});
