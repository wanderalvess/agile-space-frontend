'use client';

import { useCallback, useEffect, useMemo, useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { ChevronRight, Heart, MessageSquare, PartyPopper, Trash2 } from 'lucide-react';
import { EmptyState, ErrorState, LoadingSkeleton, PageShell } from '@/components/page';
import { useToast } from '@/hooks/use-toast';
import { ceu, CORES_DOS_FOGOS, fogo, lugaresNoCeu, type MuralDaVirada as Mural, type NoMural, type Reacao } from '@/lib/nosso-ano';
import { cn } from '@/lib/utils';
import { HistoriaEmTelaCheia } from './Historia';
import { nossoAnoApi } from './nosso-ano-api';
import { linkNossoAno, useAnoESquad, useHistoria } from './useNossoAno';

const ANEL = 'focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white focus-visible:ring-offset-2 focus-visible:ring-offset-[#0b1530]';
const PILULA = cn('inline-flex h-11 items-center justify-center gap-1.5 rounded-full px-3.5 text-[15px] font-semibold transition-colors', ANEL);
const MAX_ESTRELAS = 1500;
const cor = (i: number) => CORES_DOS_FOGOS[i % CORES_DOS_FOGOS.length];

export function MuralDaVirada() {
  const { ano, pedida, ativa } = useAnoESquad();
  const router = useRouter();
  const { toast } = useToast();
  const [mural, setMural] = useState<Mural>();
  const [erro, setErro] = useState('');
  const [vez, setVez] = useState(0);
  const recarregar = useCallback(() => setVez((v) => v + 1), []);
  const { historia: nossa } = useHistoria(ano, ativa);

  useEffect(() => {
    let vivo = true;
    nossoAnoApi.mural(ano).then((m) => { if (vivo) { setMural(m); setErro(''); } }, (e: Error) => vivo && setErro(e.message));
    return () => { vivo = false; };
  }, [ano, vez]);

  const reagir = async (s: NoMural, tipo: Reacao) => {
    const ligar = !s.minhasReacoes.includes(tipo);
    const muda = (on: boolean) => setMural((m) => m && {
      ...m, estrelas: Math.max(0, m.estrelas + (on ? 1 : -1)),
      historias: m.historias.map((h) => (h.squadId === s.squadId ? { ...h, minhasReacoes: on ? [...h.minhasReacoes, tipo] : h.minhasReacoes.filter((r) => r !== tipo) } : h)),
    });
    muda(ligar);
    try {
      await nossoAnoApi.reagir(ano, s.squadId, tipo, ligar);
    } catch (e) {
      muda(!ligar);
      toast({ title: 'A reação não foi salva', description: (e as Error).message, variant: 'destructive' });
    }
  };

  return (
    <PageShell documentTitle="Mural da Virada">
      {erro && !mural ? <ErrorState description={erro} onRetry={recarregar} /> : !mural ? <LoadingSkeleton variant="cards" label="Abrindo o mural" /> : (
        <section className="overflow-hidden rounded-3xl bg-[#0b1530] text-white max-sm:-mx-4 max-sm:-mt-6 max-sm:rounded-none">
          <Ceu mural={mural} />
          <div className="mx-auto flex max-w-[1240px] flex-col gap-8 px-5 pb-12 sm:px-8">
            <div className="flex flex-wrap items-end justify-between gap-x-12 gap-y-4">
              <h1 className="m-0 font-headline text-5xl font-extrabold tracking-tight sm:text-[64px] !leading-none">Mural da Virada</h1>
              <p className="m-0 max-w-[430px] text-[17px] leading-normal text-white/85">
                Cada squad é um fogo, e cada reação acende uma estrela.{mural.estrelas > 0 && ` ${mural.estrelas === 1 ? 'Já temos a primeira' : `Já são ${mural.estrelas.toLocaleString('pt-BR')}`} no nosso céu.`}
              </p>
            </div>
            {nossa && (
              <div className="flex flex-wrap items-center gap-3">
                {nossa.podeMontar && nossa.aberto && <Link href={linkNossoAno('/montar', ano)} className={cn(PILULA, 'bg-white px-5 text-[#0b1530] hover:bg-white/90')}>{nossa.compartilhada ? 'Mudar a nossa' : 'Montar a nossa'}</Link>}
                {nossa.aberto && <Link href={linkNossoAno('/frase', ano)} className={cn(PILULA, 'bg-[#24346a] px-5 hover:bg-[#2f4283]')}>Escrever a minha frase</Link>}
                {nossa.compartilhada && <Link href={linkNossoAno('/imagem', ano)} className={cn(PILULA, 'bg-[#24346a] px-5 hover:bg-[#2f4283]')}>Levar para um grupo</Link>}
                {!nossa.compartilhada && nossa.aberto && <span className="text-[15px] text-white/85">A história da nossa squad ainda é um rascunho.</span>}
              </div>
            )}
            {mural.historias.length === 0 ? (
              <EmptyState title="O céu ainda está vazio" description="As histórias aparecem aqui quando a liderança de cada squad compartilhar." />
            ) : (
              <div className="grid items-start gap-5 sm:grid-cols-[repeat(auto-fill,minmax(300px,1fr))]">
                {mural.historias.map((s, i) => <CartaoDaSquad key={s.squadId} s={s} i={i} ano={ano} aberto={mural.aberto} onReagir={(t) => void reagir(s, t)} onMudou={recarregar} />)}
              </div>
            )}
            <p className="m-0 text-[15px] text-white/85">{mural.aberto ? 'O mural recebe histórias, reações e recados até 15 de janeiro.' : `O mural de ${ano} já encerrou. As histórias continuam aqui.`}</p>
          </div>
        </section>
      )}
      {pedida && <HistoriaPedida key={pedida} ano={ano} squad={pedida} onFechar={() => router.replace(linkNossoAno('', ano), { scroll: false })} />}
    </PageShell>
  );
}

/** Dois recortes do mesmo céu: no celular as squads se arrumam em mais fileiras, para o fogo não ficar miúdo. */
function Ceu({ mural }: { mural: Mural }) {
  const muitas = mural.historias.length > 24;
  return (
    <>
      <Recorte mural={mural} largura={390} altura={muitas ? 420 : 270} risco={2.2} className="sm:hidden" />
      <Recorte mural={mural} largura={1200} altura={muitas ? 520 : 360} risco={3.4} className="max-sm:hidden" testId="estrelas" />
    </>
  );
}

function Recorte({ mural, largura, altura, risco, className, testId }: { mural: Mural; largura: number; altura: number; risco: number; className: string; testId?: string }) {
  const n = mural.historias.length;
  const margem = largura * 0.04;
  const lugares = useMemo(() => lugaresNoCeu(n, largura - margem * 2, altura - 50), [n, largura, altura, margem]);
  // As estrelas ficam atrás dos fogos e param de ser desenhadas em 1500; o número ao lado continua contando.
  const estrelas = useMemo(() => ceu(Math.min(MAX_ESTRELAS, mural.estrelas), largura, altura), [mural.estrelas, largura, altura]);
  return (
    <svg aria-hidden="true" viewBox={`0 0 ${largura} ${altura}`} fill="none" strokeLinecap="round" className={cn('mb-6 block w-full', className)}>
      <path data-testid={testId} d={estrelas} stroke="#fff" strokeWidth={largura > 400 ? 3 : 1.8} opacity={0.8} />
      {lugares.map((l, i) => <path key={mural.historias[i].squadId} d={fogo(l.x + margem, l.y + 25, l.r, l.r < 26 ? 12 : 20)} stroke={cor(i)} strokeWidth={l.r < 26 ? risco * 0.6 : risco} />)}
    </svg>
  );
}

function CartaoDaSquad({ s, i, ano, aberto, onReagir, onMudou }: { s: NoMural; i: number; ano: number; aberto: boolean; onReagir: (t: Reacao) => void; onMudou: () => void }) {
  const [recados, setRecados] = useState(false);
  const c = cor(i);
  const botao = (tipo: Reacao, nome: string, rotulo: string, Icone: typeof Heart) => {
    const on = s.minhasReacoes.includes(tipo);
    return (
      <button type="button" aria-pressed={on} aria-label={`${rotulo} ${s.nome}`} onClick={() => onReagir(tipo)} className={cn(PILULA, on ? 'text-[#0b1530]' : 'bg-[#24346a] hover:bg-[#2f4283]')} style={on ? { background: c } : undefined}>
        <Icone aria-hidden="true" className="h-[18px] w-[18px]" strokeWidth={1.5} />{nome}
      </button>
    );
  };
  return (
    <article className="flex flex-col overflow-hidden rounded-[18px] bg-[#17244c]">
      <Link href={linkNossoAno('', ano, s.squadId)} scroll={false} className={cn('flex flex-1 flex-col gap-3.5 px-6 pb-4 pt-6 text-white focus-visible:ring-inset', ANEL)}>
        <span className="flex items-center gap-2.5">
          <svg aria-hidden="true" viewBox="0 0 28 28" className="h-7 w-7 shrink-0"><path d={fogo(14, 14, 13, 12)} stroke={c} strokeWidth={2} strokeLinecap="round" /></svg>
          <h2 className="m-0 min-w-0 break-words text-base font-semibold">{s.nome}</h2>
        </span>
        {s.desejo && <span className="break-words font-headline text-2xl font-semibold leading-snug">{s.desejo}</span>}
        <span className="mt-auto flex items-center gap-1 text-[15px] font-semibold" style={{ color: c }}>Ver a história<ChevronRight aria-hidden="true" className="h-4 w-4" strokeWidth={1.5} /></span>
      </Link>
      <div className="flex gap-2 px-4 pb-4">
        {aberto && botao('COMEMORAR', 'Comemorar', 'Comemorar com', PartyPopper)}
        {aberto && botao('AMEI', 'Amei', 'Amei a história de', Heart)}
        {(aberto || s.recados.length > 0) && (
          <button type="button" aria-expanded={recados} aria-label={`Recados para ${s.nome}${s.recados.length > 0 ? ', já tem recado' : ''}`} onClick={() => setRecados(!recados)} className={cn(PILULA, 'relative ml-auto bg-[#24346a] hover:bg-[#2f4283]')}><MessageSquare aria-hidden="true" className="h-[18px] w-[18px]" strokeWidth={1.5} />{/* Só diz que há recado; contar viraria comparação entre squads. */}{s.recados.length > 0 && <span aria-hidden="true" className="absolute right-2 top-2 h-2.5 w-2.5 rounded-full ring-2 ring-[#17244c]" style={{ background: c }} />}</button>
        )}
      </div>
      {recados && <Recados s={s} ano={ano} aberto={aberto} onMudou={onMudou} />}
    </article>
  );
}

function Recados({ s, ano, aberto, onMudou }: { s: NoMural; ano: number; aberto: boolean; onMudou: () => void }) {
  const { toast } = useToast();
  const [texto, setTexto] = useState('');
  const [ocupado, setOcupado] = useState(false);
  const fazer = async (acao: () => Promise<void>, falha: string, depois?: () => void) => {
    setOcupado(true);
    try { await acao(); depois?.(); onMudou(); }
    catch (e) { toast({ title: falha, description: (e as Error).message, variant: 'destructive' }); }
    finally { setOcupado(false); }
  };
  return (
    <div className="flex flex-col gap-3 bg-[#1e2d5d] px-6 pb-5 pt-4">
      {s.recados.length === 0 && <p className="m-0 text-[15px] text-white/85">Nenhum recado ainda.</p>}
      <ul className="m-0 flex max-h-64 list-none flex-col gap-2.5 overflow-y-auto overflow-x-hidden p-0">
        {s.recados.map((r) => (
          <li key={r.id} className="flex items-start gap-2 text-[15px] leading-snug">
            <span className="min-w-0 flex-1 break-words"><strong>{r.autor}{r.squad ? `, ${r.squad}` : ''}:</strong> {r.texto}</span>
            {r.podeApagar && <button type="button" disabled={ocupado} aria-label={`Apagar o recado de ${r.autor}`} onClick={() => void fazer(() => nossoAnoApi.apagarRecado(ano, s.squadId, r.id), 'O recado não foi apagado')} className={cn('-my-2.5 -mr-3 flex h-11 w-11 shrink-0 items-center justify-center rounded-full hover:bg-white/10', ANEL)}><Trash2 aria-hidden="true" className="h-4 w-4" strokeWidth={1.5} /></button>}
          </li>
        ))}
      </ul>
      {aberto && (
        <form className="flex items-end gap-2" onSubmit={(e) => { e.preventDefault(); if (texto.trim()) void fazer(() => nossoAnoApi.recado(ano, s.squadId, texto), 'O recado não foi enviado', () => setTexto('')); }}>
          <label className="flex min-w-0 flex-1 flex-col gap-1.5 text-sm text-white/85">Seu recado
            <input value={texto} maxLength={200} onChange={(e) => setTexto(e.target.value)} className={cn('h-11 w-full rounded-[10px] border border-[#7c8bbd] bg-[#0b1530] px-3 text-base text-white', ANEL)} />
          </label>
          <button type="submit" disabled={ocupado || !texto.trim()} className={cn(PILULA, 'bg-white text-[#0b1530] disabled:opacity-60')}>Enviar</button>
        </form>
      )}
    </div>
  );
}

function HistoriaPedida({ ano, squad, onFechar }: { ano: number; squad: string; onFechar: () => void }) {
  const { historia, erro } = useHistoria(ano, squad);
  const { toast } = useToast();
  useEffect(() => {
    if (!erro) return;
    toast({ title: 'Esta história não abriu', description: erro, variant: 'destructive' });
    onFechar();
    // eslint-disable-next-line react-hooks/exhaustive-deps -- uma vez por erro
  }, [erro]);
  return historia ? <HistoriaEmTelaCheia h={historia} onFechar={onFechar} /> : null;
}
