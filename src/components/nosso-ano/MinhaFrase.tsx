'use client';

import { useState } from 'react';
import { Textarea } from '@/components/ui/textarea';
import { Button } from '@/components/ui/button';
import { EmptyState, ErrorState, LoadingSkeleton, PageHeader, PageShell } from '@/components/page';
import { FOCUS_RING, PRIMARY_BUTTON } from '@/components/room-kit/tokens';
import { useToast } from '@/hooks/use-toast';
import { TIPOS_FRASE, type HistoriaDaSquad, type TipoFrase } from '@/lib/nosso-ano';
import { cn } from '@/lib/utils';
import { nossoAnoApi } from './nosso-ano-api';
import { linkNossoAno, useAnoESquad, useHistoria } from './useNossoAno';

export function MinhaFrase() {
  const { ano, squad } = useAnoESquad();
  const { historia, erro, tentarDeNovo, trocar } = useHistoria(ano, squad);
  return (
    <PageShell documentTitle={`Minha frase para ${ano}`} width="narrow">
      {!squad ? <EmptyState title="Você ainda não está em uma squad" description="A frase entra na história da sua squad." />
        : erro ? <ErrorState description={erro} onRetry={tentarDeNovo} />
          : !historia ? <LoadingSkeleton variant="cards" rows={3} label="Abrindo" />
            : !historia.aberto ? <EmptyState title={`O Nosso ${ano} já encerrou`} description="As frases ficam abertas de 1º de dezembro a 15 de janeiro." />
              : <Formulario key={historia.squadId} h={historia} onMudou={trocar} />}
    </PageShell>
  );
}

function Formulario({ h, onMudou }: { h: HistoriaDaSquad; onMudou: (h: HistoriaDaSquad) => void }) {
  const { toast } = useToast();
  const [tipo, setTipo] = useState<TipoFrase>('OBRIGADO');
  const salva = (t: TipoFrase) => h.frases.find((f) => f.minha && f.tipo === t)?.texto ?? '';
  const [textos, setTextos] = useState<Partial<Record<TipoFrase, string>>>({});
  const [salvando, setSalvando] = useState(false);
  const opcao = TIPOS_FRASE.find((t) => t.id === tipo)!;
  const texto = textos[tipo] ?? salva(tipo);
  const mudou = texto.trim() !== salva(tipo);

  const enviar = async () => {
    setSalvando(true);
    try {
      onMudou(await nossoAnoApi.minhaFrase(h.ano, h.squadId, tipo, texto));
      setTextos((t) => ({ ...t, [tipo]: undefined }));
      toast({ title: texto.trim() ? 'Frase enviada para a squad' : 'Frase apagada' });
    } catch (e) {
      toast({ title: 'A frase não foi enviada', description: (e as Error).message, variant: 'destructive' });
    } finally {
      setSalvando(false);
    }
  };

  return (
    <>
      <PageHeader title={`Deixe a sua marca no ${h.ano} da squad`} breadcrumb={[{ label: `Nosso ${h.ano}`, href: linkNossoAno('', h.ano) }, { label: 'Minha frase' }]} />
      <form className="flex max-w-xl flex-col gap-5" onSubmit={(e) => { e.preventDefault(); void enviar(); }}>
        <div role="group" aria-label="Tipo de frase" className="flex flex-col gap-2.5">
          {TIPOS_FRASE.map((t) => (
            <button key={t.id} type="button" aria-pressed={t.id === tipo} onClick={() => setTipo(t.id)}
              className={cn('flex min-h-[52px] items-center justify-between gap-3 rounded-xl border-2 px-4 text-left font-semibold text-foreground transition-colors', t.id === tipo ? 'border-primary bg-primary/10' : 'border-border bg-card hover:bg-muted/50', FOCUS_RING)}>
              {t.nome}{salva(t.id) && <span className="text-sm font-normal text-muted-foreground">Enviada</span>}
            </button>
          ))}
        </div>
        <label className="flex flex-col gap-2 font-semibold text-foreground">{opcao.pergunta}
          <Textarea rows={4} maxLength={140} placeholder={opcao.exemplo} value={texto} onChange={(e) => setTextos((t) => ({ ...t, [tipo]: e.target.value }))} className="resize-none text-base font-normal" />
        </label>
        <p className="m-0 text-sm leading-relaxed text-muted-foreground">{texto.length} de 140 letras. A liderança escolhe quais frases entram; as escolhidas aparecem com o seu primeiro nome, para todas as squads.</p>
        <Button type="submit" disabled={salvando || !mudou} className={cn(PRIMARY_BUTTON, 'h-12 self-start px-8 max-sm:w-full')}>{salvando ? 'Enviando…' : salva(tipo) && !texto.trim() ? 'Apagar a minha frase' : 'Enviar para a squad'}</Button>
      </form>
    </>
  );
}
