'use client';

/**
 * Squad › Configurações › Avisos: tudo o que a SQUAD recebe, num lugar só e sempre da squad aberta (o nome vem no título;
 * quem chega por um link com `?squadId=` já cai na squad do link, ver `useSquadFromLink`). Só a liderança desta squad mexe;
 * o servidor confere de novo. O que chega no sino de cada pessoa fica em Meu espaço › Notificações › Minhas squads.
 */

import { useCallback, useEffect, useState } from 'react';
import Link from 'next/link';
import { PageHeader } from '@/components/page';
import { Card } from '@/components/ui/card';
import { useActiveSquad } from '@/hooks/useActiveSquad';
import { ChatSettings } from '@/app/acompanhamento/ChatSettings';
import { SendNowBand, SendNowButton, useSendNow } from '@/app/acompanhamento/SendNow';
import { useAvisos, type AvisosState } from '@/app/acompanhamento/useAvisos';
import { useSquadChat } from '@/app/acompanhamento/useSquadChat';
import { DiscrepancyAlertSettings } from '@/components/squad/hub/DiscrepancyAlertSettings';
import { ActionsAlertSettings } from '@/components/squad/hub/ActionsAlertSettings';
import { meusAvisosApi } from '@/components/workspace/meus-avisos-api';
import { MINHAS_SQUADS_HREF, squadPhrase } from '@/lib/squad-link';
import { leadershipOnlyEdit } from '@/lib/leadership-copy';

const LINK = 'font-semibold text-foreground underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring';

/** Envio ligado no portal (resumo de horas e discrepâncias). Sem a resposta, não afirma nada. */
function useEnvios(): { horas: boolean | null; discrepancias: boolean | null } {
  const [state, setState] = useState<{ horas: boolean | null; discrepancias: boolean | null }>({ horas: null, discrepancias: null });
  useEffect(() => {
    let alive = true;
    meusAvisosApi.squads().then(
      (d) => { if (alive) setState({ horas: d.horasEnvioAtivo, discrepancias: d.discrepanciasEnvioAtivo }); },
      () => {},
    );
    return () => { alive = false; };
  }, []);
  return state;
}

function HoursDigestCard({ squadId, squadName, avisos, chatOn, horasAtivo }: {
  squadId: string; squadName: string; avisos: AvisosState; chatOn: boolean; horasAtivo: boolean | null;
}) {
  const sendNow = avisos.sendNow;
  const send = useSendNow(useCallback(() => sendNow(squadId), [sendNow, squadId]), () => {});
  const hasJira = !!avisos.byId[squadId];
  return (
    <Card className="overflow-hidden">
      <div className="flex flex-wrap items-start justify-between gap-3 p-5">
        <div className="min-w-0 flex-1">
          <h3 className="text-base font-bold text-foreground">Resumo diário de horas</h3>
          <p className="text-[13px] text-muted-foreground">
            Todo dia útil, cedo: quanto cada pessoa lançou no Jira no dia útil anterior e quem ficou com 0 h. Vai para o
            Google Chat da squad e para o sino de quem lidera e deixou ligado em{' '}
            <Link href={MINHAS_SQUADS_HREF} className={LINK}>Meu espaço › Notificações</Link>.
          </p>
          {horasAtivo === false && (
            <p className="mt-2 text-[13px] text-muted-foreground">O envio diário está desligado no portal; o “Enviar status agora” funciona.</p>
          )}
          {!hasJira && avisos.avisos && (
            <p className="mt-2 text-[13px] text-muted-foreground">A squad precisa de um projeto do Jira para ter o resumo de horas.</p>
          )}
        </div>
        {hasJira && <SendNowButton state={send} />}
      </div>
      {hasJira && <SendNowBand state={send} squadName={squadName} chatOn={chatOn} />}
    </Card>
  );
}

export function SquadAvisosSection() {
  const { squadId, squadName } = useActiveSquad();
  const chat = useSquadChat();
  const avisos = useAvisos();
  const envios = useEnvios();
  const name = squadName || squadId;
  const status = squadId ? chat.byId[squadId] : undefined;

  const header = (
    <PageHeader
      title={`Avisos da ${squadPhrase(name)}`}
      subtitle={`O que a squad recebe e onde. ${leadershipOnlyEdit()}`}
    />
  );

  if (!chat.loaded) {
    return (
      <>
        {header}
        <Card className="p-5 text-sm text-muted-foreground" role="status">Carregando os avisos da squad…</Card>
      </>
    );
  }
  if (!status || !squadId) {
    return (
      <>
        {header}
        <Card className="flex flex-col gap-2 p-5 text-sm" role="status">
          <p className="font-semibold text-foreground">{leadershipOnlyEdit(`os avisos da ${squadPhrase(name)}`)}</p>
          <p className="text-muted-foreground">
            Os avisos que chegam para você ficam em <Link href={MINHAS_SQUADS_HREF} className={LINK}>Meu espaço › Notificações</Link>.
            Se você lidera outra squad, troque de squad no cabeçalho.
          </p>
        </Card>
      </>
    );
  }

  return (
    <>
      {header}
      <p className="text-[13px] text-muted-foreground">
        O que chega no seu sino você escolhe em <Link href={MINHAS_SQUADS_HREF} className={LINK}>Meu espaço › Notificações</Link>.
        Quem mais vê o Acompanhamento fica em <Link href="/squad/pessoas/acompanhamento" className={LINK}>Pessoas › Acompanhamento</Link>.
      </p>

      <Card className="overflow-hidden [&>div]:border-t-0">
        <ChatSettings squadId={squadId} status={status} chat={chat} />
      </Card>

      <HoursDigestCard squadId={squadId} squadName={name} avisos={avisos} chatOn={!!status.configured} horasAtivo={envios.horas} />

      <Card className="p-5">
        <ActionsAlertSettings squadId={squadId} />
      </Card>

      <Card className="flex flex-col gap-3 p-5">
        {envios.discrepancias === false && (
          <p role="note" className="rounded-xl border border-amber-500/40 bg-amber-500/10 px-4 py-3 text-[13px] text-foreground">
            O envio automático de discrepâncias ainda está pausado no portal. Você já pode configurar; os avisos começam quando ele for ligado.
          </p>
        )}
        <DiscrepancyAlertSettings squadId={squadId} inSquadAvisos />
      </Card>
    </>
  );
}
