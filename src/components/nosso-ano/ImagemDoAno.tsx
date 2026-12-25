import { forwardRef } from 'react';
import { ImageIcon } from 'lucide-react';
import { AJUSTE_INICIAL, areaDaFoto, cena, encaixarTitulo, PALETAS, recorte, RODAPE_DA_FOTO, type Ajuste, type EscolhasDaImagem, type Foto } from '@/lib/nosso-ano-imagem';

export interface NumeroDaImagem { id: string; valor: number; rotulo: string }

/** Altura da passagem entre a foto limpa e o texto. */
const VEU = 130;

interface Props {
  ano: number;
  squad: string;
  escolhas: EscolhasDaImagem;
  numeros: NumeroDaImagem[];
  /** Só na memória do navegador. */
  foto?: Foto | null;
  ajuste?: Ajuste;
}

/**
 * A imagem em tamanho real (1080 x 1080 ou 1080 x 1920). Estilo todo inline: é este elemento que vira PNG.
 * Nunca leva nome de pessoa nem frase do time, porque sai do portal.
 */
export const ImagemDoAno = forwardRef<HTMLDivElement, Props>(function ImagemDoAno({ ano, squad, escolhas, numeros, foto, ajuste = AJUSTE_INICIAL }, ref) {
  const { fundo, emPe: v, modo } = escolhas;
  const p = PALETAS[escolhas.paleta];
  const H = v ? 1920 : 1080;
  const cheia = fundo === 'foto' && escolhas.fotoCheia;
  const texto = escolhas.titulo.trim() || `Nosso ${ano}`;
  // Sobre a foto inteira o título fica em uma linha só, para cobrir o mínimo dela.
  const { linhas, tamanho } = cheia ? { linhas: [texto], tamanho: Math.round(Math.min(v ? 160 : 124, 930 / (0.57 * texto.length))) } : encaixarTitulo(texto, v);
  const area = areaDaFoto(v, cheia);
  const r = foto && recorte(foto, area, ajuste);
  const a4 = String(ano);
  const gigantes = fundo !== 'gigante' ? [] : v
    ? [{ txt: a4.slice(0, 2), tam: 760, topo: 40, cor: p.f2 }, { txt: a4.slice(2), tam: 760, topo: 1350, cor: p.a }]
    : [{ txt: a4, tam: 470, topo: 716, cor: p.f2 }];
  const titulo = 'var(--font-outfit), sans-serif';
  return (
    <div ref={ref} style={{ position: 'relative', width: 1080, height: H, overflow: 'hidden', background: p.bg, color: p.t, fontFamily: 'var(--font-inter), sans-serif' }}>
      <svg aria-hidden="true" viewBox={`0 0 1080 ${H}`} width={1080} height={H} style={{ position: 'absolute', inset: 0 }}>
        {!cheia && cena(fundo, p, v).map((c, i) => <path key={i} d={c.d} fill={c.f} stroke={c.s} strokeWidth={c.w} strokeLinecap="round" strokeLinejoin="round" />)}
      </svg>
      {gigantes.map((g) => (
        <div key={g.txt + g.topo} aria-hidden="true" style={{ position: 'absolute', left: 0, right: 0, top: g.topo, textAlign: 'center', whiteSpace: 'nowrap', fontFamily: titulo, fontWeight: 800, fontSize: g.tam, lineHeight: 0.8, letterSpacing: '-0.04em', color: g.cor }}>{g.txt}</div>
      ))}
      {fundo === 'foto' && (
        <div style={{ position: 'absolute', left: 0, right: 0, top: cheia || v ? 0 : 700, height: area.altura, overflow: 'hidden', display: 'flex', flexDirection: 'column', gap: 14, alignItems: 'center', justifyContent: 'center', background: p.f1, fontSize: 34, fontWeight: 600 }}>
          {foto && r
            // eslint-disable-next-line @next/next/no-img-element -- data: URL montada no aparelho; o otimizador do Next não se aplica
            ? <img src={foto.url} alt="" draggable={false} style={{ position: 'absolute', left: r.esquerda, top: r.topo, width: r.largura, height: r.altura, maxWidth: 'none' }} />
            : <><ImageIcon size={96} strokeWidth={1.5} aria-hidden="true" />Sua foto</>}
        </div>
      )}
      <div style={{
        position: 'absolute', display: 'flex', flexDirection: 'column',
        // O véu na cor da paleta garante a leitura sobre qualquer foto, clara ou escura.
        ...(cheia
          ? { left: 0, right: 0, bottom: 0, padding: `${VEU}px 72px 72px`, background: `linear-gradient(to top, ${p.bg} ${RODAPE_DA_FOTO}px, ${p.bg}e0 calc(100% - ${VEU}px), ${p.bg}00 100%)` }
          : { left: 72, right: 72, top: v ? (fundo === 'foto' ? 1010 : 690) : 76 }),
      }}>
        <div style={{ fontFamily: titulo, fontWeight: 800, fontSize: tamanho, lineHeight: 1, letterSpacing: '-0.03em' }}>{linhas.map((l, i) => <div key={i} style={{ whiteSpace: 'nowrap' }}>{l}</div>)}</div>
        <div style={{ marginTop: 22, maxWidth: v || cheia ? 936 : 620, fontSize: squad.length > 26 ? 34 : 42, lineHeight: 1.2, fontWeight: 600 }}>{squad}</div>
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
