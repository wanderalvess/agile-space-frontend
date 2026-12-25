'use client';

import { useEffect, useMemo, useRef, useState, useSyncExternalStore, type ReactNode } from 'react';
import Link from 'next/link';
import { Dices, Download, ImagePlus, Link2, MessageSquare, Share2 } from 'lucide-react';
import { toBlob } from 'html-to-image';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Textarea } from '@/components/ui/textarea';
import { EmptyState, ErrorState, LoadingSkeleton, PageHeader, PageShell } from '@/components/page';
import { FOCUS_RING, PRIMARY_BUTTON } from '@/components/room-kit/tokens';
import { useToast } from '@/hooks/use-toast';
import type { HistoriaDaSquad } from '@/lib/nosso-ano';
import { FUNDOS, lerEscolhas, MAX_FRASE_DA_IMAGEM, MAX_TITULO, PALETAS, type EscolhasDaImagem, type FundoId, type PaletaId } from '@/lib/nosso-ano-imagem';
import { cn } from '@/lib/utils';
import { ImagemDoAno, type NumeroDaImagem } from './ImagemDoAno';
import { nossoAnoApi } from './nosso-ano-api';
import { linkNossoAno, useAnoESquad, useHistoria } from './useNossoAno';

const LADO_MAX = 340;
const PALETA_IDS = Object.keys(PALETAS) as PaletaId[];

export function LevarParaGrupo() {
  const { ano, squad } = useAnoESquad();
  const { historia, erro, tentarDeNovo } = useHistoria(ano, squad);
  return (
    <PageShell documentTitle="Levar para um grupo">
      {!squad ? <EmptyState title="Você ainda não está em uma squad" description="A imagem é feita com a história da sua squad." />
        : erro ? <ErrorState description={erro} onRetry={tentarDeNovo} />
          : !historia ? <LoadingSkeleton variant="cards" rows={3} label="Abrindo" />
            : !historia.compartilhada || !historia.daSquad ? <EmptyState title="A história ainda não está no mural" description="Depois que a liderança compartilhar, dá para levar a imagem a um grupo." actions={<Button asChild className={PRIMARY_BUTTON}><Link href={linkNossoAno('', ano)}>Abrir o mural</Link></Button>} />
              : <Editor key={historia.squadId} h={historia} />}
    </PageShell>
  );
}

/** Só totais do time, e só os que a história mostra. */
export function numerosDaImagem(h: HistoriaDaSquad): NumeroDaImagem[] {
  const n = h.numeros;
  const fora = (id: 'entregamos' | 'decidimos' | 'aprendemos') => h.ocultos.includes(id);
  const itens: [string, number, string, string][] = [
    ['entregues', fora('entregamos') ? 0 : n.entregues, 'tarefa entregue', 'tarefas entregues'],
    ['estimadas', fora('decidimos') ? 0 : n.estimadas, 'estimativa', 'estimativas'],
    ['retros', fora('aprendemos') ? 0 : n.retros, 'retro do time', 'retros do time'],
    ['ideias', n.ideias, 'ideia lançada', 'ideias lançadas'],
    ['pessoas', n.pessoas, 'pessoa no time', 'pessoas no time'],
  ];
  return itens.filter(([, v]) => v > 0).map(([id, valor, um, varios]) => ({ id, valor, rotulo: valor === 1 ? um : varios }));
}

/** Reduz a foto e devolve um data: URL. Nada sai do aparelho. */
async function prepararFoto(arquivo: File): Promise<string> {
  const bmp = await createImageBitmap(arquivo);
  const escala = Math.min(1, 1600 / Math.max(bmp.width, bmp.height));
  const tela = document.createElement('canvas');
  tela.width = Math.round(bmp.width * escala);
  tela.height = Math.round(bmp.height * escala);
  tela.getContext('2d')!.drawImage(bmp, 0, 0, tela.width, tela.height);
  bmp.close();
  return tela.toDataURL('image/jpeg', 0.88);
}

const semAssinatura = () => () => {};
const assinarLargura = (cb: () => void) => { window.addEventListener('resize', cb); return () => window.removeEventListener('resize', cb); };
/** No celular a prévia cabe na largura da tela, com a margem da página e a da moldura. */
const ladoDaPrevia = () => Math.min(LADO_MAX, window.innerWidth - 56);
/** Compartilhar arquivo pelo sistema: quase todo celular, alguns computadores. */
const compartilhaArquivo = () => {
  try { return !!navigator.canShare?.({ files: [new File([''], 'a.png', { type: 'image/png' })] }); } catch { return false; }
};

function lerGuardado(chave: string): unknown {
  try { return JSON.parse(localStorage.getItem(chave) ?? 'null'); } catch { return null; }
}

function Editor({ h }: { h: HistoriaDaSquad }) {
  const { toast } = useToast();
  const chave = `nosso-ano-imagem:${h.ano}:${h.squadId}`;
  const numeros = useMemo(() => numerosDaImagem(h), [h]);
  const [e, setE] = useState<EscolhasDaImagem>(() => lerEscolhas(lerGuardado(chave), {
    fundo: 'cidade', paleta: 'noite', emPe: false, titulo: `Nosso ${h.ano}`, modo: numeros.length ? 'numeros' : 'nada',
    numeros: numeros.slice(0, 3).map((n) => n.id), frase: (h.ocultos.includes('desejo') ? '' : h.desejo ?? '').slice(0, MAX_FRASE_DA_IMAGEM),
  }));
  const [foto, setFoto] = useState<string | null>(null);
  const podeCompartilhar = useSyncExternalStore(semAssinatura, compartilhaArquivo, () => false);
  const mudar = (parte: Partial<EscolhasDaImagem>) => {
    const novo = { ...e, ...parte };
    setE(novo);
    try { localStorage.setItem(chave, JSON.stringify(novo)); } catch { /* navegador sem espaço: vale só nesta visita */ }
  };
  const escolhidos = numeros.filter((n) => e.numeros.includes(n.id));
  const faltaFoto = e.fundo === 'foto' && !foto;

  // O arquivo fica pronto antes do toque: o celular só abre a lista de aplicativos se a resposta ao toque for imediata.
  const real = useRef<HTMLDivElement>(null);
  const versao = JSON.stringify([e, foto?.length, escolhidos.length]);
  const [pronta, setPronta] = useState<{ versao: string; arquivo: File | null }>({ versao: '', arquivo: null });
  useEffect(() => {
    if (faltaFoto) return;
    let vivo = true;
    const t = setTimeout(async () => {
      const no = real.current;
      if (!no) return;
      try {
        await document.fonts?.ready;
        const opcoes = { width: 1080, height: e.emPe ? 1920 : 1080, pixelRatio: 1, style: { transform: 'none' } };
        // Com foto, o Safari só pinta a imagem na segunda passada.
        if (foto) await toBlob(no, opcoes);
        const blob = await toBlob(no, opcoes);
        if (vivo) setPronta({ versao, arquivo: blob && new File([blob], `nosso-${h.ano}.png`, { type: 'image/png' }) });
      } catch (err) {
        console.error('Não foi possível montar a imagem', err);
        if (vivo) setPronta({ versao, arquivo: null });
      }
    }, 450);
    return () => { vivo = false; clearTimeout(t); };
    // eslint-disable-next-line react-hooks/exhaustive-deps -- `versao` resume tudo o que muda o desenho
  }, [versao, faltaFoto]);
  const arquivo = pronta.versao === versao ? pronta.arquivo : null;
  const falhou = pronta.versao === versao && !pronta.arquivo;

  const link = () => `${window.location.origin}${linkNossoAno('', h.ano, h.squadId)}`;
  const baixar = () => {
    if (!arquivo) return;
    const url = URL.createObjectURL(arquivo);
    const a = document.createElement('a');
    a.href = url;
    a.download = arquivo.name;
    a.click();
    setTimeout(() => URL.revokeObjectURL(url), 10_000);
    toast({ title: 'Imagem baixada' });
  };
  const escolherGrupo = async () => {
    if (!arquivo) return;
    try {
      await navigator.share({ files: [arquivo], text: `Nosso ${h.ano}, ${h.nome}` });
    } catch (err) {
      if ((err as Error).name !== 'AbortError') toast({ title: 'O aparelho não abriu a lista', description: 'Baixe a imagem e anexe no grupo.', variant: 'destructive' });
    }
  };
  const copiar = async () => {
    try { await navigator.clipboard.writeText(link()); toast({ title: 'Link copiado', description: 'Ele pede login no portal.' }); }
    catch { toast({ title: 'O link não foi copiado', description: link(), variant: 'destructive' }); }
  };
  const [enviando, setEnviando] = useState(false);
  const noChat = async () => {
    setEnviando(true);
    try {
      const { resultado } = await nossoAnoApi.googleChat(h.ano, h.squadId);
      if (resultado === 'ENVIADO') toast({ title: 'Mensagem enviada ao Google Chat da squad' });
      else toast({ title: resultado === 'SEM_CHAT' ? 'A squad não tem Google Chat ligado' : 'O Google Chat não respondeu', description: resultado === 'SEM_CHAT' ? 'Ligue em Configurações da squad, Avisos.' : 'Tente de novo em alguns minutos.', variant: 'destructive' });
    } catch (err) {
      toast({ title: 'A mensagem não foi enviada', description: (err as Error).message, variant: 'destructive' });
    } finally {
      setEnviando(false);
    }
  };
  const sortear = () => {
    const outro = <T,>(l: readonly T[], agora: T) => { const r = l.filter((x) => x !== agora); return r[Math.floor(Math.random() * r.length)]; };
    mudar({ fundo: outro(FUNDOS.map(([id]) => id).filter((id) => id !== 'foto' || !!foto), e.fundo), paleta: outro(PALETA_IDS, e.paleta) });
  };
  const receberFoto = async (f: File | undefined) => {
    if (!f) return;
    try { setFoto(await prepararFoto(f)); } catch { toast({ title: 'Esta foto não abriu', description: 'Use uma imagem JPG ou PNG.', variant: 'destructive' }); }
  };

  const lado = useSyncExternalStore(assinarLargura, ladoDaPrevia, () => LADO_MAX);
  const escala = lado / (e.emPe ? 1920 : 1080);
  return (
    <>
      <PageHeader title="Levar para um grupo" subtitle="A imagem não leva nome de pessoas nem as frases do time." breadcrumb={[{ label: 'Mural da Virada', href: linkNossoAno('', h.ano) }, { label: 'Imagem' }]} />
      <div className="grid items-start gap-x-14 gap-y-8 max-lg:grid-cols-1 lg:grid-cols-[400px_minmax(0,1fr)]">
        <div className="flex flex-col gap-3 lg:sticky lg:top-24">
          <div className="flex justify-center rounded-2xl bg-muted p-3 sm:p-7">
            <div className="overflow-hidden rounded-xl" style={{ width: 1080 * escala, height: lado }}>
              <div aria-label="Prévia da imagem" role="img" style={{ width: 1080, transform: `scale(${escala})`, transformOrigin: '0 0' }}>
                <ImagemDoAno ref={real} ano={h.ano} squad={h.nome} escolhas={e} numeros={escolhidos} foto={foto} />
              </div>
            </div>
          </div>
          {podeCompartilhar && <Button className={cn(PRIMARY_BUTTON, 'h-12 gap-2 text-base')} disabled={!arquivo} onClick={() => void escolherGrupo()}><Share2 aria-hidden="true" className="h-[18px] w-[18px]" strokeWidth={1.5} />{arquivo || faltaFoto || falhou ? 'Escolher o grupo' : 'Preparando a imagem…'}</Button>}
          <Button variant={podeCompartilhar ? 'outline' : 'default'} className={cn('h-12 gap-2', !podeCompartilhar && cn(PRIMARY_BUTTON, 'text-base'))} disabled={!arquivo} onClick={baixar}><Download aria-hidden="true" className="h-[18px] w-[18px]" strokeWidth={1.5} />{arquivo || faltaFoto || falhou || podeCompartilhar ? 'Baixar imagem' : 'Preparando a imagem…'}</Button>
          <div className="grid grid-cols-2 gap-2">
            <Button variant="outline" className="h-11 gap-2" onClick={() => void copiar()}><Link2 aria-hidden="true" className="h-4 w-4" strokeWidth={1.5} />Copiar link</Button>
            <Button variant="outline" className="h-11 gap-2" onClick={sortear}><Dices aria-hidden="true" className="h-4 w-4" strokeWidth={1.5} />Sortear</Button>
          </div>
          {h.podeMontar && h.aberto && <Button variant="outline" className="h-auto min-h-12 gap-2 whitespace-normal py-2" disabled={enviando} onClick={() => void noChat()}><MessageSquare aria-hidden="true" className="h-4 w-4 shrink-0" strokeWidth={1.5} />Mandar o link no Google Chat da squad</Button>}
          <p role="status" className="m-0 text-sm text-muted-foreground">{faltaFoto ? 'Escolha a foto do time para baixar a imagem.' : falhou ? 'A imagem não pôde ser montada neste navegador.' : ''}</p>
        </div>

        <div className="flex min-w-0 flex-col gap-7">
          <Grupo titulo="Fundo">
            <div className="grid grid-cols-[repeat(auto-fill,minmax(92px,1fr))] gap-x-3 gap-y-3.5">
              {FUNDOS.map(([id, nome]) => (
                <button key={id} type="button" aria-pressed={e.fundo === id} onClick={() => mudar({ fundo: id })} className={cn('flex flex-col gap-1.5 rounded-xl text-left text-sm font-semibold text-foreground', FOCUS_RING)}>
                  <Miniatura h={h} fundo={id} paleta={e.paleta} ativa={e.fundo === id} foto={id === 'foto' ? foto : null} />{nome}
                </button>
              ))}
            </div>
            {e.fundo === 'foto' && (
              <div className="flex flex-col items-start gap-2 rounded-xl border border-border bg-card p-4">
                <label className={cn('inline-flex h-11 cursor-pointer items-center gap-2 rounded-lg border border-border bg-background px-4 font-semibold text-foreground hover:bg-muted/60 has-[:focus-visible]:ring-2 has-[:focus-visible]:ring-ring')}>
                  <ImagePlus aria-hidden="true" className="h-4 w-4" strokeWidth={1.5} />{foto ? 'Trocar a foto' : 'Escolher a foto'}
                  <input type="file" accept="image/*" className="sr-only" onChange={(ev) => { void receberFoto(ev.target.files?.[0]); ev.target.value = ''; }} />
                </label>
                <p className="m-0 text-sm text-muted-foreground">A foto não vai para o portal: a imagem é montada no seu aparelho. Confira se todo mundo que aparece concorda.</p>
              </div>
            )}
          </Grupo>
          <Grupo titulo="Cores">
            <div className="flex flex-wrap gap-3.5">
              {PALETA_IDS.map((id) => {
                const p = PALETAS[id];
                return (
                  <button key={id} type="button" aria-pressed={e.paleta === id} aria-label={p.nome} title={p.nome} onClick={() => mudar({ paleta: id })} className={cn('flex h-11 w-[72px] overflow-hidden rounded-[10px] ring-offset-2 ring-offset-background', e.paleta === id && 'ring-[3px] ring-primary', FOCUS_RING)}>
                    <span className="flex-[2] self-stretch" style={{ background: p.bg }} /><span className="flex-1 self-stretch" style={{ background: p.a }} /><span className="flex-1 self-stretch" style={{ background: p.b }} />
                  </button>
                );
              })}
            </div>
          </Grupo>
          <Grupo titulo="Formato"><Chips opcoes={[['q', 'Quadrada'], ['v', 'Em pé']]} ligado={(id) => (id === 'v') === e.emPe} onEscolher={(id) => mudar({ emPe: id === 'v' })} /></Grupo>
          <label className="flex flex-col gap-2.5 font-semibold text-foreground">Título
            <Input value={e.titulo} maxLength={MAX_TITULO} placeholder={`Nosso ${h.ano}`} onChange={(ev) => mudar({ titulo: ev.target.value })} className="h-12 max-w-md text-base font-normal" />
          </label>
          <Grupo titulo="O que mostrar">
            <Chips opcoes={[...(numeros.length ? [['numeros', 'Números'] as const] : []), ['frase', 'Uma frase'], ['nada', 'Só o título']]} ligado={(id) => id === e.modo} onEscolher={(id) => mudar({ modo: id as EscolhasDaImagem['modo'] })} />
            {e.modo === 'numeros' && numeros.length > 0 && (
              <>
                <p className="m-0 text-[15px] text-muted-foreground">Escolha até três números.</p>
                <Chips opcoes={numeros.map((n) => [n.id, `${n.valor.toLocaleString('pt-BR')} ${n.rotulo}`] as const)} ligado={(id) => e.numeros.includes(id)}
                  onEscolher={(id) => { const vale = e.numeros.filter((x) => numeros.some((n) => n.id === x)); mudar({ numeros: vale.includes(id) ? vale.filter((x) => x !== id) : [...vale, id].slice(-3) }); }} />
              </>
            )}
            {e.modo === 'frase' && <Textarea aria-label="Frase da imagem" rows={2} maxLength={MAX_FRASE_DA_IMAGEM} value={e.frase} onChange={(ev) => mudar({ frase: ev.target.value })} className="max-w-xl resize-none text-base" />}
          </Grupo>
        </div>
      </div>
    </>
  );
}

function Grupo({ titulo, children }: { titulo: string; children: ReactNode }) {
  return <section aria-label={titulo} className="flex flex-col gap-3"><h2 className="m-0 text-base font-semibold text-foreground">{titulo}</h2>{children}</section>;
}

function Chips({ opcoes, ligado, onEscolher }: { opcoes: readonly (readonly [string, string])[]; ligado: (id: string) => boolean; onEscolher: (id: string) => void }) {
  return (
    <div className="flex flex-wrap gap-2">
      {opcoes.map(([id, nome]) => (
        <button key={id} type="button" aria-pressed={ligado(id)} onClick={() => onEscolher(id)} className={cn('min-h-11 rounded-xl border-2 px-4 text-[15px] font-semibold text-foreground transition-colors', ligado(id) ? 'border-primary bg-primary/10' : 'border-border bg-card hover:bg-muted/50', FOCUS_RING)}>{nome}</button>
      ))}
    </div>
  );
}

function Miniatura({ h, fundo, paleta, ativa, foto }: { h: HistoriaDaSquad; fundo: FundoId; paleta: PaletaId; ativa: boolean; foto: string | null }) {
  return (
    <span aria-hidden="true" className={cn('block h-[92px] w-[92px] overflow-hidden rounded-xl ring-offset-2 ring-offset-background', ativa && 'ring-[3px] ring-primary')}>
      <span className="block" style={{ width: 1080, transform: `scale(${92 / 1080})`, transformOrigin: '0 0' }}>
        <ImagemDoAno ano={h.ano} squad="" numeros={[]} foto={foto} escolhas={{ fundo, paleta, emPe: false, titulo: `Nosso ${h.ano}`, modo: 'nada', numeros: [], frase: '' }} />
      </span>
    </span>
  );
}
