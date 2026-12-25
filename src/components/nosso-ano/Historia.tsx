'use client';

import { useEffect, useMemo, useState, useSyncExternalStore, type ReactNode } from 'react';
import * as DialogPrimitive from '@radix-ui/react-dialog';
import { ArrowLeft, Star, X } from 'lucide-react';
import { CARTOES, cartoesDaHistoria, ceu, cidade, desde, fogo, nomeDoMes, plural, type CartaoId, type HistoriaDaSquad } from '@/lib/nosso-ano';
import { cn } from '@/lib/utils';

const DEITADA = '(min-aspect-ratio: 1/1)';
const assinar = (cb: () => void) => {
  const m = window.matchMedia(DEITADA);
  m.addEventListener('change', cb);
  return () => m.removeEventListener('change', cb);
};

const CORES_DAS_PESSOAS = ['#c4b5fd', '#93c5fd', '#fcd34d', '#6ee7b7', '#fda4af'];
const ANEL = 'focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white focus-visible:ring-offset-2 focus-visible:ring-offset-[#0b1530]';
const BOTAO = cn('inline-flex h-[52px] items-center justify-center rounded-full text-base font-semibold transition-opacity hover:opacity-90', ANEL);

function Cena({ children, largo }: { children: ReactNode; largo: boolean }) {
  return (
    <svg aria-hidden="true" viewBox={largo ? '0 0 1366 768' : '0 0 390 844'} preserveAspectRatio={largo ? 'xMaxYMax slice' : 'xMidYMax slice'} fill="none" className="absolute inset-0 h-full w-full">
      {children}
    </svg>
  );
}

function CenaDoCartao({ id, h, largo }: { id: CartaoId; h: HistoriaDaSquad; largo: boolean }) {
  const [w, alt] = largo ? [1366, 768] : [390, 844];
  const janelas = useMemo(
    () => (id === 'entregamos' ? cidade(h.numeros.entregues, largo ? { x: 720, largura: 646, chao: 768, altura: 620, base: 60 } : { x: 2, largura: 386, chao: 844, altura: 410, base: 104 }) : null),
    [id, h.numeros.entregues, largo],
  );
  const estrelas = <path d={ceu(largo ? 46 : 22, w, alt * 0.62)} stroke="#fff" strokeWidth={2.4} strokeLinecap="round" opacity={0.6} />;
  if (id === 'abertura') {
    const [x, y, k] = largo ? [980, 330, 1.75] : [196, 300, 1];
    return (
      <Cena largo={largo}>
        {estrelas}
        <g strokeLinecap="round" strokeWidth={4 * k}>
          <path d={fogo(x, y, 142 * k, 28)} stroke="#fbbf24" />
          <path d={fogo(x, y, 78 * k, 16)} stroke="#f97316" />
          <path d={fogo(x + (largo ? 285 : 130), y + (largo ? 230 : 174), 46 * k, 14)} stroke="#38bdf8" />
        </g>
      </Cena>
    );
  }
  if (id === 'entregamos' && janelas) {
    return <Cena largo={largo}>{estrelas}<path d={janelas.predios} fill="#1b2c5c" /><path d={janelas.apagadas} fill="#2a3d73" /><path d={janelas.acesas} fill="#fbbf24" /></Cena>;
  }
  if (id === 'desejo') {
    const [x, r] = largo ? [1040, 250] : [195, 178];
    const raios = Array.from({ length: 13 }, (_, k) => {
      const a = Math.PI * (1 + k / 12), fora = r + (k % 2 ? 58 : 90);
      return `M${x + Math.cos(a) * (r + 22)} ${alt + Math.sin(a) * (r + 22)}L${x + Math.cos(a) * fora} ${alt + Math.sin(a) * fora}`;
    }).join('');
    return <Cena largo={largo}><path d={raios} stroke="#fbbf24" strokeWidth={5} strokeLinecap="round" /><circle cx={x} cy={alt} r={r} fill="#fbbf24" /></Cena>;
  }
  return null;
}

/** O conteúdo de um cartão. `largo` = tela deitada (projetor, computador); senão, celular em pé. */
export function CartaoDaHistoria({ id, h, largo }: { id: CartaoId; h: HistoriaDaSquad; largo: boolean }) {
  const n = h.numeros;
  const escolhidas = h.frases.filter((f) => f.escolhida);
  const grande = largo ? 'text-[clamp(4rem,14vh,7.5rem)] [@media(max-height:500px)]:text-[44px]' : 'text-[64px]';
  const titulo = cn('m-0 font-headline font-bold tracking-tight', largo ? 'text-[clamp(2.25rem,7vh,3.75rem)] leading-[1.08]' : 'text-[40px] leading-[1.1]');
  const apoio = cn('m-0 text-white/85', largo ? 'text-[clamp(1rem,3vh,1.45rem)] leading-normal [@media(max-height:500px)]:text-sm [@media(max-height:500px)]:leading-snug' : 'text-[17px] leading-normal');
  const coluna = cn('relative flex min-h-0 flex-1 flex-col gap-4', largo ? 'max-w-[46%] overflow-y-auto px-16 [justify-content:safe_center] [@media(max-height:500px)]:gap-2 [@media(max-height:500px)]:px-8' : 'px-7 pt-6');

  switch (id) {
    case 'abertura':
      return (
        <div className={cn(coluna, !largo && 'justify-end pb-7')}>
          <h2 className={cn('m-0 font-headline font-extrabold tracking-tight', grande, 'leading-none')}>Nosso<br />{h.ano}</h2>
          <p className={apoio}>O ano da {comSquad(h.nome)}, contado por quem fez.</p>
          {n.pessoas > 0 && (
            <div className="flex items-center gap-4">
              <div className="flex" aria-hidden="true">
                {n.siglas.map((s, i) => (
                  <span key={i} className="-mr-2 flex h-10 w-10 items-center justify-center rounded-full border-2 border-[#0b1530] text-[13px] font-bold text-[#0b1530]" style={{ background: CORES_DAS_PESSOAS[i % 5] }}>{s}</span>
                ))}
              </div>
              <span className="whitespace-nowrap text-[15px] text-white/85">{plural(n.pessoas, 'pessoa', 'pessoas')} no time</span>
            </div>
          )}
        </div>
      );
    case 'entregamos': {
      const porJanela = Math.max(1, Math.ceil(n.entregues / 600));
      return (
        <div className={coluna}>
          <div className={cn('font-headline font-extrabold tracking-tighter text-[#fbbf24]', largo ? 'text-[clamp(6rem,26vh,13rem)] [@media(max-height:500px)]:text-[68px]' : n.entregues > 999 ? 'text-[96px]' : 'text-[120px]', 'leading-[0.95]')}>{n.entregues.toLocaleString('pt-BR')}</div>
          <h2 className={cn('m-0 font-headline font-semibold', largo ? 'text-[clamp(1.75rem,6vh,3rem)]' : 'text-[28px]', 'leading-tight')}>{n.entregues === 1 ? 'tarefa entregue' : 'tarefas entregues'}</h2>
          <p className={cn(apoio, !largo && 'text-base leading-normal')}>
            {porJanela === 1 ? 'Cada janela acesa é uma delas.' : `Cada janela acesa vale ${porJanela} delas.`}
            {n.entreguesDesde && ` Contadas desde ${desde(n.entreguesDesde)}.`}
            {h.destaques && ` Entre os destaques: ${h.destaques.replace(/\.$/, '')}.`}
          </p>
        </div>
      );
    }
    case 'decidimos':
      return (
        <div className={cn('relative flex min-h-0 flex-1', largo ? 'items-center justify-between gap-10 px-16 [@media(max-height:500px)]:gap-4 [@media(max-height:500px)]:px-8' : 'flex-col justify-between px-7 pb-9 pt-6')}>
          <div aria-hidden="true" className={cn('relative h-[230px] w-[300px] shrink self-center', largo && 'order-2 mr-[6vw] scale-[1.35] [@media(max-height:500px)]:scale-[0.8] [@media(max-height:500px)]:mr-0')}>
            <div className="absolute left-0 top-9 h-[180px] w-[126px] -rotate-[14deg] rounded-2xl bg-[#38bdf8]" />
            <div className="absolute right-0 top-9 h-[180px] w-[126px] rotate-[14deg] rounded-2xl bg-[#f97316]" />
            <div className="absolute left-[87px] top-3 flex h-[180px] w-[126px] items-center justify-center rounded-2xl bg-white text-[#0b1530]"><Star className="h-16 w-16 fill-current" strokeWidth={1.5} /></div>
          </div>
          <div className={cn('flex flex-col gap-4', largo && 'max-w-[46%]')}>
            <h2 className={titulo}>Estimamos {plural(n.estimadas, 'tarefa', 'tarefas')} juntos</h2>
            {n.consensos > 0 && (
              <>
                <p className={apoio}>{n.consensos === 1 ? 'Em uma delas, todo mundo mostrou a mesma carta.' : `Em ${n.consensos.toLocaleString('pt-BR')} delas, todo mundo mostrou a mesma carta.`}</p>
                <div aria-hidden="true" className="flex gap-1">
                  <div className="h-3 rounded-full bg-[#fbbf24]" style={{ flex: `${n.consensos} 1 0` }} />
                  {n.estimadas > n.consensos && <div className="h-3 rounded-full bg-[#5563a5]" style={{ flex: `${n.estimadas - n.consensos} 1 0` }} />}
                </div>
              </>
            )}
          </div>
        </div>
      );
    case 'aprendemos':
      return (
        <div className={cn('relative flex min-h-0 flex-1', largo ? 'items-center justify-between gap-10 px-16 [@media(max-height:500px)]:gap-4 [@media(max-height:500px)]:px-8' : 'flex-col justify-between gap-6 px-7 pb-9 pt-7')}>
          <div className={cn('flex flex-col gap-3', largo && 'max-w-[42%]')}>
            <h2 className={titulo}>{plural(n.retros, 'retro', 'retros')} para melhorar o jogo</h2>
            {n.cartaoMaisVotado && <p className={apoio}>O cartão mais votado do ano:</p>}
          </div>
          {n.cartaoMaisVotado && (
            <div className={cn('flex min-h-0 -rotate-2 flex-col gap-5 rounded-md bg-[#fde68a] px-6 py-6 text-[#2b1d05]', largo ? 'mr-[4vw] w-[40%] [@media(max-height:500px)]:gap-3 [@media(max-height:500px)]:px-5 [@media(max-height:500px)]:py-4' : 'mx-1.5 mb-8')}>
              <p className={cn('m-0 line-clamp-6 break-words font-headline font-semibold', n.cartaoMaisVotado.texto.length > 90 ? 'text-xl' : largo ? 'text-3xl [@media(max-height:500px)]:text-xl' : 'text-[26px]', 'leading-snug')}>{n.cartaoMaisVotado.texto}</p>
              <p className="m-0 flex items-center gap-2 text-[15px] font-semibold"><Star aria-hidden="true" className="h-[18px] w-[18px]" strokeWidth={1.75} />{plural(n.cartaoMaisVotado.votos, 'voto', 'votos')}, na retro de {nomeDoMes(n.cartaoMaisVotado.mes)}</p>
            </div>
          )}
        </div>
      );
    case 'obrigado': {
      const frases = escolhidas.filter((f) => f.tipo !== 'DESEJO');
      const agradece = frases.some((f) => f.tipo === 'OBRIGADO');
      return (
        <div className={cn('relative flex min-h-0 flex-1 flex-col gap-6', largo ? 'justify-center px-16 [@media(max-height:500px)]:gap-3 [@media(max-height:500px)]:px-8' : 'px-7 pt-7')}>
          <h2 className={cn('m-0 font-headline font-extrabold tracking-tight', largo ? 'text-[clamp(3rem,10vh,5.5rem)] [@media(max-height:500px)]:text-4xl' : 'text-[52px]', 'leading-none')}>{agradece ? 'Obrigado' : 'O que ficou'}</h2>
          <ul className={cn('m-0 grid min-h-0 list-none gap-x-14 gap-y-5 overflow-y-auto p-0', largo && frases.length > 2 && 'grid-cols-2')}>
            {frases.map((f, i) => (
              <li key={f.id} className={cn('flex flex-col gap-1', !largo && i % 2 === 1 && 'pl-8')}>
                <span className={cn('break-words font-headline font-medium', largo ? 'text-[clamp(1.1rem,3.6vh,1.75rem)] [@media(max-height:500px)]:text-base' : frases.length > 3 ? 'text-lg' : 'text-[23px]', 'leading-snug')}>{f.texto}</span>
                <span className="text-[15px] text-[#f7d9e4]">{f.autor}{f.tipo === 'MOMENTO' && ', sobre o momento do ano'}</span>
              </li>
            ))}
          </ul>
        </div>
      );
    }
    case 'desejo':
      return (
        <div className={cn(coluna, 'gap-5', largo && 'max-w-[56%] [@media(max-height:500px)]:gap-3')}>
          <h2 className={cn('m-0 font-headline font-extrabold tracking-tight', grande, 'leading-none')}>Que venha {h.ano + 1}</h2>
          {h.desejo && <p className={cn('m-0 break-words font-headline font-medium', largo ? 'text-[clamp(1.4rem,4.4vh,2.1rem)] [@media(max-height:500px)]:text-xl' : 'text-[25px]', 'leading-snug')}>{h.desejo}</p>}
          {escolhidas.filter((f) => f.tipo === 'DESEJO').map((f) => (
            <p key={f.id} className={cn('m-0 break-words', largo ? 'text-xl' : 'text-[17px]', 'leading-snug')}>{f.texto} <span className="font-semibold">{f.autor}</span></p>
          ))}
          <p className="m-0 text-[15px] leading-normal">Em dezembro, o portal traz este desejo de volta.</p>
        </div>
      );
  }
}

/** "Squad Fiscal" já diz o que é; "Fiscal" vira "squad Fiscal". */
export function comSquad(nome: string) {
  return /^squad\b/i.test(nome) ? nome : `squad ${nome}`;
}

/** Cartão com fundo e desenho, sem os botões: é o que a prévia da montagem usa. */
export function PalcoDoCartao({ id, h, largo, children }: { id: CartaoId; h: HistoriaDaSquad; largo: boolean; children?: ReactNode }) {
  return (
    <div className="relative flex h-full w-full flex-col overflow-hidden text-white" style={{ background: CARTOES.find((c) => c.id === id)!.fundo }}>
      <CenaDoCartao id={id} h={h} largo={largo} />
      {children ?? <CartaoDaHistoria id={id} h={h} largo={largo} />}
    </div>
  );
}

/** A história em tela cheia: toque ou setas para passar, Esc para sair. */
export function HistoriaEmTelaCheia({ h, onFechar, rotuloFinal = 'Ver o Mural da Virada' }: { h: HistoriaDaSquad; onFechar: () => void; rotuloFinal?: string }) {
  const largo = useSyncExternalStore(assinar, () => window.matchMedia(DEITADA).matches, () => false);
  const cartoes = useMemo(() => cartoesDaHistoria(h), [h]);
  const [i, setI] = useState(0);
  const ultimo = cartoes.length - 1;
  useEffect(() => {
    const tecla = (e: KeyboardEvent) => {
      if (e.key === 'ArrowRight') setI((k) => Math.min(ultimo, k + 1));
      if (e.key === 'ArrowLeft') setI((k) => Math.max(0, k - 1));
    };
    window.addEventListener('keydown', tecla);
    return () => window.removeEventListener('keydown', tecla);
  }, [ultimo]);

  const id = cartoes[Math.min(i, ultimo)];
  return (
    <DialogPrimitive.Root open onOpenChange={(o) => { if (!o) onFechar(); }}>
      <DialogPrimitive.Portal>
        <DialogPrimitive.Overlay className="fixed inset-0 z-50 bg-[#0b1530]" />
        <DialogPrimitive.Content aria-describedby={undefined} className="fixed inset-0 z-50 bg-[#0b1530] outline-none">
          <DialogPrimitive.Title className="sr-only">Nosso {h.ano}, {h.nome}</DialogPrimitive.Title>
          {id ? (
            <PalcoDoCartao id={id} h={h} largo={largo}>
              <div className={cn('relative flex shrink-0 flex-col gap-2 pt-[max(1.1rem,env(safe-area-inset-top))]', largo ? 'px-16 [@media(max-height:500px)]:gap-0 [@media(max-height:500px)]:px-8 [@media(max-height:500px)]:pt-3' : 'px-5')}>
                <div aria-hidden="true" className="flex max-w-md gap-1.5">
                  {cartoes.map((c, k) => <span key={c} className={cn('h-1 flex-1 rounded-full', k <= i ? 'bg-white' : 'bg-white/30')} />)}
                </div>
                <div className="flex items-center justify-between">
                  <span className={cn('min-w-0 truncate font-semibold', largo ? 'text-xl [@media(max-height:500px)]:text-[15px]' : 'text-[15px]')}>{h.nome}</span>
                  <DialogPrimitive.Close aria-label="Fechar a história" className={cn('-mr-2.5 flex h-11 w-11 shrink-0 items-center justify-center rounded-full', largo && 'bg-[#0b1530]/60', ANEL)}><X aria-hidden="true" className="h-[22px] w-[22px]" strokeWidth={1.75} /></DialogPrimitive.Close>
                </div>
              </div>
              <div key={id} aria-live="polite" className="relative flex min-h-0 flex-1 flex-col motion-safe:animate-in motion-safe:fade-in motion-safe:duration-300"><CartaoDaHistoria id={id} h={h} largo={largo} /></div>
              <div className={cn('relative flex shrink-0 gap-3 pb-[max(1.5rem,env(safe-area-inset-bottom))] pt-3', largo ? 'px-16 [@media(max-height:500px)]:px-8 [@media(max-height:500px)]:pb-3 [@media(max-height:500px)]:pt-2' : 'px-5')}>
                {i > 0 && <button type="button" onClick={() => setI(i - 1)} aria-label="Cartão anterior" className={cn(BOTAO, 'w-[52px] shrink-0 bg-[#0b1530] text-white ring-1 ring-white/20')}><ArrowLeft aria-hidden="true" className="h-5 w-5" strokeWidth={1.75} /></button>}
                {i < ultimo
                  ? <button type="button" onClick={() => setI(i + 1)} className={cn(BOTAO, 'bg-white px-10 text-[#0b1530]', !largo && 'flex-1')}>{i === 0 ? 'Começar' : 'Próximo'}</button>
                  : <button type="button" onClick={onFechar} className={cn(BOTAO, 'bg-[#0b1530] px-10 text-white ring-1 ring-white/20', !largo && 'flex-1')}>{rotuloFinal}</button>}
              </div>
            </PalcoDoCartao>
          ) : (
            <div className="flex h-full flex-col items-center justify-center gap-5 p-8 text-center text-white">
              <p className="text-lg">Todos os cartões desta história estão escondidos.</p>
              <button type="button" onClick={onFechar} className={cn(BOTAO, 'bg-white px-8 text-[#0b1530]')}>Voltar</button>
            </div>
          )}
        </DialogPrimitive.Content>
      </DialogPrimitive.Portal>
    </DialogPrimitive.Root>
  );
}
