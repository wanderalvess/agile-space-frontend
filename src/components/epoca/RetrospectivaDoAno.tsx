'use client';

import { useEffect, useRef, useState } from 'react';
import { useRouter, useSearchParams } from 'next/navigation';
import { Sparkles } from 'lucide-react';
import { uiPreferencesApi } from '@/app/squad/jira-reports-api';
import { FOCUS_RING, PRIMARY_BUTTON } from '@/components/room-kit/tokens';
import { Modal } from '@/components/room-kit/Modal';
import { Button } from '@/components/ui/button';
import { meuTrabalhoApi } from '@/components/workspace/meu-trabalho-api';
import { useAnoDaRetrospectiva, useEnfeitesLigados } from '@/hooks/useEpoca';
import { destaquesDoPortal, destaquesDoTrabalho, type Destaque } from '@/lib/retrospectiva-ano';
import { cn } from '@/lib/utils';
import { buscarNumerosDoAno } from './retrospectiva-api';

const VISTA = 'retrospectiva-ano-vista';

/** undefined = carregando; string = não deu, com o motivo. */
type Leitura = Destaque[] | string | undefined;

const motivo = (e: unknown) => (e instanceof Error && e.message ? e.message : 'Não foi possível ler agora.');

/**
 * Botão "Seu 2026" na saudação e a janela "Obrigado por 2026". O aviso do sino e do Google Chat chega por
 * `/?retrospectiva=2026`, que abre a janela mesmo depois de 5/1.
 */
export function RetrospectivaDoAno({ nome }: { nome: string }) {
  const emPauta = useAnoDaRetrospectiva();
  const router = useRouter();
  const pedido = Number(useSearchParams()?.get('retrospectiva'));
  const peloLink = Number.isInteger(pedido) && pedido >= 2025 && pedido <= new Date().getFullYear();
  const ano = peloLink ? pedido : emPauta;
  if (!ano) return null;
  return (
    <JanelaDoAno key={ano} ano={ano} nome={nome} emPauta={ano === emPauta} peloLink={peloLink} onFecharLink={() => router.replace('/', { scroll: false })} />
  );
}

interface JanelaProps {
  ano: number;
  nome: string;
  emPauta: boolean;
  peloLink: boolean;
  onFecharLink: () => void;
}

/** Em pauta, abre sozinha uma única vez por pessoa. */
function JanelaDoAno({ ano, nome, emPauta, peloLink, onFecharLink }: JanelaProps) {
  const [enfeites] = useEnfeitesLigados();
  const [porClique, setPorClique] = useState(false);
  const marcada = useRef(false);
  const aberta = porClique || peloLink;
  const setAberta = (abrir: boolean) => {
    setPorClique(abrir);
    if (!abrir && peloLink) onFecharLink();
  };
  const [portal, setPortal] = useState<Leitura>();
  const [trabalho, setTrabalho] = useState<Leitura>();

  // Abre sozinha só para quem tem número para ver, deixou os enfeites ligados e ainda não viu este ano.
  // Sem resposta do servidor não abre: melhor não mostrar do que repetir a cada visita.
  useEffect(() => {
    if (!enfeites || !emPauta || aberta || marcada.current) return;
    let vivo = true;
    (async () => {
      const visto = await uiPreferencesApi.get(VISTA);
      if (!vivo || (typeof visto === 'number' && visto >= ano)) return;
      const destaques = destaquesDoPortal(await buscarNumerosDoAno(ano));
      if (!vivo || destaques.length === 0) return;
      await uiPreferencesApi.put(VISTA, ano);
      marcada.current = true;
      if (!vivo) return;
      setPortal(destaques);
      setPorClique(true);
    })().catch(() => {});
    return () => { vivo = false; };
  }, [ano, enfeites, emPauta, aberta]);

  // As horas passam pelo Jira e podem demorar: só são lidas com a janela aberta, sem segurar o resto.
  useEffect(() => {
    if (!aberta) return;
    let vivo = true;
    // Quem já viu pelo botão ou pelo aviso não a recebe de novo sozinha.
    if (emPauta && !marcada.current) {
      marcada.current = true;
      uiPreferencesApi.put(VISTA, ano).catch(() => {});
    }
    if (!Array.isArray(portal)) {
      buscarNumerosDoAno(ano).then((n) => vivo && setPortal(destaquesDoPortal(n)), (e) => vivo && setPortal(motivo(e)));
    }
    if (!Array.isArray(trabalho)) {
      meuTrabalhoApi.list(`${ano}-01-01`, `${ano}-12-31`).then((r) => vivo && setTrabalho(destaquesDoTrabalho(r)), (e) => vivo && setTrabalho(motivo(e)));
    }
    return () => { vivo = false; };
    // Só ao abrir: cada abertura tenta de novo o que falhou.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [aberta, ano]);

  const virou = new Date().getFullYear() > ano;
  const vazio = Array.isArray(portal) && Array.isArray(trabalho) && portal.length + trabalho.length === 0;

  return (
    <li>
      <button
        type="button"
        onClick={() => setAberta(true)}
        className={cn('inline-flex h-7 items-center gap-1.5 rounded-full border border-primary/40 bg-card px-3 font-semibold text-foreground transition-colors hover:bg-muted/60', FOCUS_RING)}
      >
        <Sparkles aria-hidden="true" className="h-3.5 w-3.5 text-primary" strokeWidth={1.5} />
        Seu {ano}
      </button>
      <Modal
        open={aberta}
        onOpenChange={setAberta}
        icon={Sparkles}
        title={`Obrigado por ${ano}${nome ? `, ${nome}` : ''}`}
        description="O que você fez no ano. Só você vê estes números."
        headerExtra={<CeuDeFimDeAno />}
        bodyClassName="pt-5"
        footer={<Button className={PRIMARY_BUTTON} onClick={() => setAberta(false)}>{virou ? `Feliz ${ano + 1}` : `Que venha ${ano + 1}`}</Button>}
      >
        <div className="flex flex-col gap-6" aria-live="polite">
          {vazio ? (
            <p className="text-sm text-muted-foreground">Ainda não há números seus de {ano} aqui. No ano que vem, a gente conta essa história junto.</p>
          ) : (
            <>
              <Bloco titulo="Nos rituais do time" leitura={portal} carregando="Juntando os seus números…" vazio="Sem votações, retros ou ideias suas neste ano." />
              <Bloco titulo="No trabalho" leitura={trabalho} carregando="Somando as suas horas no Jira. Pode levar alguns segundos…" vazio={`Sem horas lançadas em ${ano}.`} />
            </>
          )}
        </div>
      </Modal>
    </li>
  );
}

function Bloco({ titulo, leitura, carregando, vazio }: { titulo: string; leitura: Leitura; carregando: string; vazio: string }) {
  return (
    <section className="flex flex-col gap-2.5">
      <h3 className="text-sm font-semibold text-foreground">{titulo}</h3>
      {!Array.isArray(leitura) || leitura.length === 0 ? (
        <p className="text-sm text-muted-foreground">{leitura === undefined ? carregando : typeof leitura === 'string' ? leitura : vazio}</p>
      ) : (
        <ul className="grid gap-2.5 sm:grid-cols-2">
          {leitura.map((d) => (
            <li key={d.rotulo} className="flex min-w-0 flex-col rounded-xl border border-border bg-muted/30 px-4 py-3">
              <span className="text-2xl font-bold tracking-tight text-foreground">{d.valor}</span>
              <span className="text-sm text-foreground">{d.rotulo}</span>
              {d.detalhe && <span className="mt-0.5 break-words text-xs text-muted-foreground">{d.detalhe}</span>}
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}

const ESTRELAS = [[30, 18], [74, 52], [118, 14], [166, 38], [352, 60], [396, 16], [440, 44], [486, 20], [528, 56]] as const;
const FOGOS = [
  { x: 118, y: 46, r: 24, cor: '#fbbf24' },
  { x: 272, y: 34, r: 28, cor: '#f97316' },
  { x: 436, y: 48, r: 22, cor: '#38bdf8' },
] as const;

/** Céu de réveillon: sempre escuro por desenho, nos dois temas. O brilho das estrelas para com "reduzir movimento". */
function CeuDeFimDeAno() {
  return (
    <svg aria-hidden="true" viewBox="0 0 560 88" preserveAspectRatio="xMidYMid slice" className="h-[88px] w-full shrink-0 bg-[#0b1530]">
      {ESTRELAS.map(([x, y], i) => (
        <circle key={x} cx={x} cy={y} r={i % 3 === 0 ? 1.6 : 1.1} fill="#fff" className="motion-safe:animate-pulse" style={{ animationDelay: `${i * 250}ms` }} />
      ))}
      {FOGOS.map(({ x, y, r, cor }) => (
        <g key={x} stroke={cor} strokeWidth="1.8" strokeLinecap="round">
          {Array.from({ length: 12 }, (_, i) => {
            const a = (i * Math.PI) / 6;
            const fora = i % 2 ? r * 0.72 : r;
            const p = (q: number) => [(x + Math.cos(a) * q).toFixed(1), (y + Math.sin(a) * q).toFixed(1)];
            const [x1, y1] = p(r * 0.35);
            const [x2, y2] = p(fora);
            return <line key={i} x1={x1} y1={y1} x2={x2} y2={y2} />;
          })}
        </g>
      ))}
    </svg>
  );
}
