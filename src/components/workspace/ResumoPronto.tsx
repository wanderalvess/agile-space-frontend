'use client';

/** Textos prontos para a daily, o 1:1 e o fechamento, montados das horas já lidas. Dá para ajustar antes de copiar. */

import { useEffect, useMemo, useState } from 'react';
import { Copy } from 'lucide-react';
import { toast } from 'sonner';
import { PAGE_CARD } from '@/components/page';
import { ModalButton } from '@/components/room-kit';
import { copyToClipboard } from '@/lib/copy-to-clipboard';
import { dailyAlerts, type MyDay } from '@/lib/meu-espaco';
import { isoDay, presetRange, type WorkItem } from '@/lib/meu-trabalho';
import { SUMMARY_LABELS, closingText, dailyText, leadershipText, type SummaryKind } from '@/lib/meu-trabalho-visao';
import { cn } from '@/lib/utils';
import { meuEspacoApi } from './meu-espaco-api';
import { meuTrabalhoApi } from './meu-trabalho-api';
import { SubTabs, TEXT_AREA } from './workspace-ui';

const KINDS = Object.keys(SUMMARY_LABELS) as SummaryKind[];

export function ResumoPronto({ items, de, ate }: { items: WorkItem[]; de: string; ate: string }) {
  const [kind, setKind] = useState<SummaryKind>('daily');
  const today = isoDay(new Date());
  // A daily fala de ontem e hoje: se o período escolhido não cobre os últimos dias, lê a última semana à parte.
  const covers = de <= presetRange(7).de && ate >= today;
  const [recent, setRecent] = useState<WorkItem[] | null>(null);
  const [failed, setFailed] = useState(false);
  const [day, setDay] = useState<MyDay | null>(null);

  useEffect(() => {
    if (kind !== 'daily' || covers || recent) return;
    let alive = true;
    const r = presetRange(7);
    meuTrabalhoApi.list(r.de, r.ate).then((d) => alive && setRecent(d.itens), () => alive && setFailed(true));
    return () => { alive = false; };
  }, [kind, covers, recent]);

  useEffect(() => {
    let alive = true;
    meuEspacoApi.hoje().then((d) => alive && setDay(d), () => {});
    return () => { alive = false; };
  }, []);

  const base = covers ? items : recent;
  const text = useMemo(() => {
    if (kind === 'lideranca') return leadershipText(items, de, ate);
    if (kind === 'fechamento') return closingText(items, de, ate);
    if (base) return dailyText(base, today, dailyAlerts(day));
    return failed ? 'Não foi possível ler as horas dos últimos dias. Escolha o período de 14 dias.' : 'Lendo as horas dos últimos dias…';
  }, [kind, items, de, ate, base, today, day, failed]);
  const [draft, setDraft] = useState(text);
  useEffect(() => setDraft(text), [text]);

  async function copy() {
    if (await copyToClipboard(draft)) toast.success('Resumo copiado.');
    else toast.error('Não foi possível copiar. Selecione o texto e copie à mão.');
  }

  return (
    <section aria-label="Resumo pronto" className={cn(PAGE_CARD, 'flex min-w-0 flex-col gap-3 p-5')}>
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h3 className="text-base font-bold text-foreground">Resumo pronto</h3>
        <div className="flex flex-wrap items-center gap-2">
          <SubTabs role="group" label="Tipo de resumo" value={kind} onChange={setKind} items={KINDS.map((id) => ({ id, label: SUMMARY_LABELS[id] }))} />
          <ModalButton variant="primary" onClick={() => void copy()}>
            <Copy className="h-4 w-4" strokeWidth={1.5} aria-hidden="true" /> Copiar
          </ModalButton>
        </div>
      </div>
      <textarea
        aria-label={`Resumo: ${SUMMARY_LABELS[kind]}`}
        value={draft}
        onChange={(e) => setDraft(e.target.value)}
        rows={Math.min(12, Math.max(3, draft.split('\n').length + 1))}
        className={TEXT_AREA}
      />
    </section>
  );
}
