'use client';

import { useEffect, useMemo, useRef, useState } from 'react';
import Link from 'next/link';
import { Play } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Checkbox } from '@/components/ui/checkbox';
import { Input } from '@/components/ui/input';
import { Switch } from '@/components/ui/switch';
import { Textarea } from '@/components/ui/textarea';
import { EmptyState, ErrorState, LoadingSkeleton, PageHeader, PageShell } from '@/components/page';
import { FOCUS_RING, PRIMARY_BUTTON } from '@/components/room-kit/tokens';
import { useToast } from '@/hooks/use-toast';
import { CARTOES, cartoesDaHistoria, resumoDoCartao, temDado, TIPOS_FRASE, type CartaoId, type HistoriaDaSquad } from '@/lib/nosso-ano';
import { cn } from '@/lib/utils';
import { HistoriaEmTelaCheia, PalcoDoCartao } from './Historia';
import { nossoAnoApi, type Montagem } from './nosso-ano-api';
import { linkNossoAno, useAnoESquad, useHistoria } from './useNossoAno';

const MAX_FRASES = 6;
const ESPERA_MS = 600;
const LINK = cn('rounded-md font-semibold underline-offset-4 hover:underline', FOCUS_RING);

export function MontagemDaHistoria() {
  const { ano, squad } = useAnoESquad();
  const { historia, erro, tentarDeNovo, trocar } = useHistoria(ano, squad);
  return (
    <PageShell documentTitle={`Montar o Nosso ${ano}`}>
      {!squad ? <EmptyState title="Você ainda não está em uma squad" description="A história é montada pela liderança de cada squad." />
        : erro ? <ErrorState description={erro} onRetry={tentarDeNovo} />
          : !historia ? <LoadingSkeleton variant="cards" rows={3} label="Juntando os números do ano" />
            : !historia.podeMontar ? <EmptyState title="Quem monta é a liderança da squad" description="Você pode deixar a sua frase para a história." actions={<Button asChild className={PRIMARY_BUTTON}><Link href={linkNossoAno('/frase', ano)}>Escrever a minha frase</Link></Button>} />
              : !historia.aberto ? <EmptyState title={`O Nosso ${ano} já encerrou`} description="A história continua no mural, só para ver." actions={<Button asChild className={PRIMARY_BUTTON}><Link href={linkNossoAno('', ano)}>Abrir o mural</Link></Button>} />
                : <Editor key={historia.squadId} inicial={historia} onServidor={trocar} />}
    </PageShell>
  );
}

function Editor({ inicial, onServidor }: { inicial: HistoriaDaSquad; onServidor: (h: HistoriaDaSquad) => void }) {
  const { toast } = useToast();
  const [m, setM] = useState<Montagem>(() => ({
    ocultos: inicial.ocultos, destaques: inicial.destaques ?? '', desejo: inicial.desejo ?? '',
    escolhidas: inicial.frases.filter((f) => f.escolhida).map((f) => f.id),
  }));
  const [ver, setVer] = useState<CartaoId>('abertura');
  const [assistindo, setAssistindo] = useState(false);
  const [estado, setEstado] = useState<'salvo' | 'salvando' | 'erro'>('salvo');
  const [compartilhando, setCompartilhando] = useState(false);
  const { ano, squadId } = inicial;

  // Um salvamento por vez, sempre com a última versão: resposta atrasada não passa por cima do que foi digitado depois.
  const atual = useRef(m);
  const pendente = useRef(false);
  const fila = useRef<Promise<void>>(Promise.resolve());
  const relogio = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  const salvarJa = () => {
    clearTimeout(relogio.current);
    fila.current = fila.current.then(async () => {
      if (!pendente.current) return;
      pendente.current = false;
      setEstado('salvando');
      try {
        await nossoAnoApi.montar(ano, squadId, atual.current);
        setEstado('salvo');
      } catch (e) {
        pendente.current = true;
        setEstado('erro');
        throw e;
      }
    });
    const desta = fila.current;
    fila.current = desta.catch(() => {});
    return desta;
  };
  const mudar = (parte: Partial<Montagem>) => {
    const novo = { ...atual.current, ...parte };
    atual.current = novo;
    pendente.current = true;
    setM(novo);
    setEstado('salvando');
    clearTimeout(relogio.current);
    relogio.current = setTimeout(() => { salvarJa().catch(() => {}); }, ESPERA_MS);
  };
  // Sair da tela logo depois de digitar não perde a última mudança.
  const aoSair = useRef(salvarJa);
  useEffect(() => { aoSair.current = salvarJa; });
  useEffect(() => () => { aoSair.current().catch(() => {}); }, []);

  const h = useMemo<HistoriaDaSquad>(() => ({
    ...inicial, ocultos: m.ocultos, destaques: m.destaques.trim() || null, desejo: m.desejo.trim() || null,
    frases: inicial.frases.map((f) => ({ ...f, escolhida: m.escolhidas.includes(f.id) })),
  }), [inicial, m]);

  const compartilhar = async () => {
    setCompartilhando(true);
    try {
      await salvarJa();
      onServidor(await nossoAnoApi.compartilhar(ano, squadId, !h.compartilhada));
    } catch (e) {
      toast({ title: 'Não deu certo', description: (e as Error).message, variant: 'destructive' });
    } finally {
      setCompartilhando(false);
    }
  };

  const cartoes = cartoesDaHistoria(h);
  const nada = cartoes.length === 0;
  // Só a capa não conta história nenhuma: pede mais um cartão antes de ir ao mural.
  const falta = !h.compartilhada && !cartoes.some((c) => c !== 'abertura');
  return (
    <>
      <PageHeader
        title={`Nosso ${ano}, ${h.nome}`}
        subtitle={h.compartilhada ? 'Compartilhada com todas as squads. O que você mudar aqui aparece na hora no mural.' : 'Rascunho. Só a squad vê até você compartilhar.'}
        breadcrumb={[{ label: 'Mural da Virada', href: linkNossoAno('', ano) }, { label: 'Montar' }]}
        actions={
          <>
            <Button variant="outline" className="h-11 gap-2" onClick={() => setAssistindo(true)} disabled={nada}><Play aria-hidden="true" className="h-4 w-4" strokeWidth={1.5} />Assistir</Button>
            <Button className={cn('h-11 px-6', !h.compartilhada && PRIMARY_BUTTON)} variant={h.compartilhada ? 'secondary' : 'default'} disabled={compartilhando || falta} onClick={() => void compartilhar()}>
              {h.compartilhada ? 'Tirar do mural' : 'Compartilhar com as squads'}
            </Button>
          </>
        }
      />
      {h.compartilhada && (
        <div role="status" className="flex flex-wrap items-center justify-between gap-x-6 gap-y-2 rounded-xl bg-emerald-500/10 px-5 py-4 text-emerald-900 dark:text-emerald-200">
          A história está no Mural da Virada, e a squad foi avisada.
          <span className="flex gap-5"><Link href={linkNossoAno('', ano)} className={LINK}>Abrir o mural</Link><Link href={linkNossoAno('/imagem', ano)} className={LINK}>Levar para um grupo</Link></span>
        </div>
      )}
      {falta && <p className="m-0 rounded-xl border border-border bg-card px-5 py-4 text-foreground">Para compartilhar, falta mais um cartão além da abertura. O jeito mais rápido é escrever o desejo para {ano + 1}.</p>}
      {h.desejoAnterior && <p className="m-0 rounded-xl border border-border bg-card px-5 py-4 text-foreground"><span className="text-muted-foreground">O desejo que a squad deixou para {ano}:</span> {h.desejoAnterior}</p>}

      <div className="grid items-start gap-6 lg:grid-cols-2 xl:grid-cols-[minmax(0,1fr)_minmax(0,1fr)_312px]">
        <section aria-label="Cartões" className="flex min-w-0 flex-col gap-3">
          <h2 className="m-0 text-lg font-semibold text-foreground">Cartões</h2>
          <ul className="m-0 list-none divide-y divide-border overflow-hidden rounded-2xl border border-border bg-card p-0">
            {CARTOES.map((c) => {
              const nome = c.id === 'desejo' ? `Que venha ${ano + 1}` : c.nome;
              const tem = temDado(h, c.id);
              const ligado = !m.ocultos.includes(c.id);
              return (
                <li key={c.id} className={cn('flex items-center gap-3 px-4 py-3', ver === c.id && 'bg-primary/10')}>
                  <button type="button" aria-pressed={ver === c.id} onClick={() => setVer(c.id)} className={cn('min-h-11 min-w-0 flex-1 rounded-md text-left text-foreground', FOCUS_RING)}>
                    <span className="block font-semibold">{nome}</span>
                    <span className="mt-0.5 block text-sm text-muted-foreground">{tem && !ligado ? 'Escondido da história' : resumoDoCartao(h, c.id)}</span>
                  </button>
                  <Switch checked={tem && ligado} disabled={!tem} aria-label={`Mostrar o cartão ${nome}`} onCheckedChange={(on) => mudar({ ocultos: on ? m.ocultos.filter((x) => x !== c.id) : [...m.ocultos, c.id] })} />
                </li>
              );
            })}
          </ul>
          <p className="m-0 text-sm leading-relaxed text-muted-foreground">Horas, atrasos e notas do Radar não entram na história. Cartão sem dado não aparece.</p>
        </section>

        <section aria-label="Textos" className="flex min-w-0 flex-col gap-4">
          <div className="flex items-baseline justify-between gap-3">
            <h2 className="m-0 text-lg font-semibold text-foreground">Frases do time</h2>
            <Link href={linkNossoAno('/frase', ano)} className={cn(LINK, 'text-sm text-primary')}>Escrever a minha</Link>
          </div>
          {h.frases.length === 0 && <p className="m-0 rounded-2xl border border-dashed border-border px-5 py-6 text-sm text-muted-foreground">Ninguém escreveu ainda. Peça ao time para abrir o Nosso {ano} na Home e tocar em “Escrever a minha frase”.</p>}
          <ul className="m-0 flex list-none flex-col gap-2.5 p-0">
            {h.frases.map((f) => {
              const cheia = !f.escolhida && m.escolhidas.length >= MAX_FRASES;
              return (
                <li key={f.id}>
                  <label className={cn('flex gap-3.5 rounded-2xl border border-border bg-card px-4 py-3.5', cheia ? 'opacity-60' : 'cursor-pointer hover:bg-muted/40')}>
                    <Checkbox className="mt-1" checked={f.escolhida} disabled={cheia} onCheckedChange={(on) => { mudar({ escolhidas: on ? [...m.escolhidas, f.id] : m.escolhidas.filter((x) => x !== f.id) }); setVer(f.tipo === 'DESEJO' ? 'desejo' : 'obrigado'); }} />
                    <span className="flex min-w-0 flex-col gap-1"><span className="break-words text-foreground">{f.texto}</span><span className="text-sm text-muted-foreground">{f.autor}, em “{TIPOS_FRASE.find((t) => t.id === f.tipo)?.nome}”</span></span>
                  </label>
                </li>
              );
            })}
          </ul>
          {h.frases.length > MAX_FRASES && <p className="m-0 text-sm text-muted-foreground">Cabem até {MAX_FRASES} frases na história.</p>}
          <label className="flex flex-col gap-2 font-semibold text-foreground">Desejo para {ano + 1}
            <Textarea rows={3} maxLength={160} value={m.desejo} placeholder="Queremos…" onFocus={() => setVer('desejo')} onChange={(e) => mudar({ desejo: e.target.value })} className="resize-none text-base font-normal" />
          </label>
          <label className="flex flex-col gap-2 font-semibold text-foreground">Destaques das entregas
            <Input maxLength={160} value={m.destaques} placeholder="Retirada na loja e troca sem nota impressa" onFocus={() => setVer('entregamos')} onChange={(e) => mudar({ destaques: e.target.value })} className="h-11 text-base font-normal" />
            <span className="text-sm font-normal text-muted-foreground">Opcional. Aparece no cartão Entregamos.</span>
          </label>
          <p role="status" className={cn('m-0 text-sm', estado === 'erro' ? 'text-red-700 dark:text-red-300' : 'text-muted-foreground')}>
            {estado === 'salvando' ? 'Salvando…' : estado === 'salvo' ? 'Tudo salvo.' : <>Não foi salvo. <button type="button" className={LINK} onClick={() => { salvarJa().catch(() => {}); }}>Tentar de novo</button></>}
          </p>
        </section>

        <section aria-label="Como vai aparecer" className="flex flex-col gap-3 max-xl:hidden">
          <h2 className="m-0 text-lg font-semibold text-foreground">Como vai aparecer</h2>
          <div className="h-[675px] w-[312px] overflow-hidden rounded-[28px] bg-[#0b1530]" inert>
            {temDado(h, ver)
              ? <div className={cn('h-[844px] w-[390px] origin-top-left scale-[0.8] pt-0', m.ocultos.includes(ver) && 'opacity-50')}><PalcoDoCartao id={ver} h={h} largo={false} /></div>
              : <p className="m-0 p-8 text-white">Este cartão não aparece na história: {resumoDoCartao(h, ver).toLowerCase()}.</p>}
          </div>
        </section>
      </div>
      {assistindo && <HistoriaEmTelaCheia h={h} onFechar={() => setAssistindo(false)} rotuloFinal="Voltar para a montagem" />}
    </>
  );
}
