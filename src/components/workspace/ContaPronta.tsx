'use client';

/** "Seu Portal está 3 de 4 pronto": o que falta ligar para o Portal trabalhar pela pessoa. Some quando está tudo pronto. */

import { useEffect, useState } from 'react';
import { Check, Circle } from 'lucide-react';
import { PAGE_CARD } from '@/components/page/styles';
import { ModalButton } from '@/components/room-kit';
import { cn } from '@/lib/utils';
import { meusAvisosApi } from './meus-avisos-api';
import { myChatApi } from './notification-preferences-api';
import type { AccountSub } from './workspace-nav';

interface Props {
  hasPhoto: boolean;
  /** undefined enquanto não se sabe. */
  hasJira: boolean | undefined;
  /** Subaba aberta: ao trocar, relê (a pessoa pode ter acabado de ligar algo). */
  sub: AccountSub;
  onGo: (sub: AccountSub) => void;
}

export function ContaPronta({ hasPhoto, hasJira, sub, onGo }: Props) {
  // undefined = lendo; null = não deu para saber (não vira cobrança).
  const [linked, setLinked] = useState<boolean | null | undefined>(undefined);
  const [chat, setChat] = useState<boolean | null | undefined>(undefined);

  useEffect(() => {
    let alive = true;
    meusAvisosApi.squads().then((d) => alive && setLinked(d.squads.length > 0 && d.squads.every((s) => s.contaJiraReconhecida)), () => alive && setLinked(null));
    myChatApi.status().then((s) => alive && setChat(s.configured), () => alive && setChat(null));
    return () => { alive = false; };
  }, [sub]);

  const steps: { id: string; ok: boolean | null | undefined; title: string; why: string; action: string; sub: AccountSub }[] = [
    { id: 'foto', ok: hasPhoto, title: 'Sua foto', why: 'O time reconhece você nas salas.', action: 'Pôr foto', sub: 'perfil' },
    { id: 'jira', ok: hasJira, title: 'Conta do Jira', why: 'Suas horas e tarefas aparecem em Meu trabalho.', action: 'Conectar', sub: 'perfil' },
    { id: 'vinculo', ok: linked, title: 'Vínculo com a squad', why: 'O Portal sabe quais itens da sprint são seus.', action: 'Ver squads', sub: 'perfil' },
    { id: 'chat', ok: chat, title: 'Google Chat pessoal', why: 'Seus avisos chegam também no Chat.', action: 'Ligar', sub: 'notificacoes' },
  ];
  if (steps.some((s) => s.ok === undefined)) return null;
  const known = steps.filter((s) => s.ok !== null);
  const done = known.filter((s) => s.ok).length;
  if (known.length === 0 || done === known.length) return null;

  return (
    <section aria-label="O que falta na sua conta" className={cn(PAGE_CARD, 'flex flex-col gap-1 p-5')}>
      <h3 className="mb-1 text-base font-bold text-foreground">Seu Portal está {done} de {known.length} pronto</h3>
      <ul className="m-0 list-none p-0">
        {known.map((s) => (
          <li key={s.id} className="flex flex-wrap items-center gap-x-3 gap-y-2 border-t border-border py-2.5 first:border-t-0">
            {s.ok
              ? <Check className="h-4 w-4 text-emerald-700 dark:text-emerald-300" strokeWidth={1.5} aria-label="Pronto" />
              : <Circle className="h-4 w-4 text-muted-foreground" strokeWidth={1.5} aria-label="Falta" />}
            <span className="flex min-w-[10rem] flex-1 flex-col">
              <span className="text-sm font-semibold text-foreground">{s.title}</span>
              <span className="text-[13px] text-muted-foreground">{s.why}</span>
            </span>
            {!s.ok && sub !== s.sub && <ModalButton className="h-9 px-3 text-[13px]" onClick={() => onGo(s.sub)}>{s.action}</ModalButton>}
          </li>
        ))}
      </ul>
    </section>
  );
}
