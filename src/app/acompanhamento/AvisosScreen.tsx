'use client';

import { useCallback } from 'react';
import Link from 'next/link';
import { PageHeader, PAGE_CARD } from '@/components/page';
import { cn } from '@/lib/utils';
import { AvisosSettings } from './AvisosSettings';
import { DesigneesSettings } from './DesigneesSettings';
import { SendNowBand, SendNowButton, useSendNow } from './SendNow';
import type { SquadAvisos } from './api';
import type { AvisosState } from './useAvisos';
import type { DesigneesState } from './useDesignees';
import { useAvisos } from './useAvisos';
import { useDesignees } from './useDesignees';
import { useSquadChat, type SquadChat } from './useSquadChat';

interface SquadAvisosCardProps {
  squad: SquadAvisos;
  avisos: AvisosState;
  chat: SquadChat;
  designees: DesigneesState;
}

/** Uma squad liderada: enviar o status agora, Google Chat e quem mais vê a tela de Acompanhamento. */
function SquadAvisosCard({ squad, avisos, chat, designees }: SquadAvisosCardProps) {
  const squadId = squad.squadId;
  const sendNow = avisos.sendNow;
  const send = useSendNow(useCallback(() => sendNow(squadId), [sendNow, squadId]), () => {});
  const name = squad.name || squad.key;
  const chatStatus = chat.byId[squadId];
  const designeeSquad = designees.byId[squadId];

  return (
    <section className={cn(PAGE_CARD, 'overflow-hidden')} aria-labelledby={`avisos-${squadId}`}>
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-border px-5 py-4">
        <h3 id={`avisos-${squadId}`} className="min-w-0 truncate text-lg font-bold text-foreground">
          {name}
        </h3>
        <SendNowButton state={send} />
      </div>
      <SendNowBand state={send} squadName={name} chatOn={!!chatStatus?.configured} />
      <p className="border-b border-border px-5 py-3 text-sm text-muted-foreground">
        Google Chat: {chatStatus?.configured ? "ligado" : "desligado"}.{" "}
        <Link href="/squad/configuracoes/avisos" className="font-semibold text-foreground underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring">
          Configurar o Google Chat da squad
        </Link>
      </p>
      {designeeSquad && <DesigneesSettings squad={designeeSquad} state={designees} />}
    </section>
  );
}

/**
 * Pessoas › Avisos: o que a liderança escolhe receber no sino, "Enviar status agora" (o Google Chat é configurado em Configurações › Avisos) e
 * quem mais vê o Acompanhamento. O conteúdo é o mesmo que morava na tela de Acompanhamento, só mudou de casa.
 */
export function AvisosScreen() {
  const avisos = useAvisos();
  const chat = useSquadChat();
  const designees = useDesignees();
  const squads = avisos.avisos?.squads ?? [];

  return (
    <>
      <PageHeader
        title="Avisos"
        subtitle="O que chega no seu sino e no Google Chat das squads que você lidera. O aviso diário das horas sai às 7h30."
      />
      <p className="text-[13px] text-muted-foreground">
        Os outros avisos do portal (salas, planos de ação, comunicados) você liga e desliga em{" "}
        <Link href="/workspace?aba=conta&sub=notificacoes" className="font-semibold text-foreground underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring">
          Meu espaço › Notificações
        </Link>
        .
      </p>
      {squads.length === 0 ? (
        <p role="status" className={cn(PAGE_CARD, 'p-5 text-sm text-muted-foreground')}>
          Nenhum aviso para configurar agora (ou ainda carregando). Os avisos são de quem lidera squads.
        </p>
      ) : (
        <>
          <AvisosSettings state={avisos} />
          {squads.map((s) => (
            <SquadAvisosCard key={s.squadId} squad={s} avisos={avisos} chat={chat} designees={designees} />
          ))}
        </>
      )}
    </>
  );
}
