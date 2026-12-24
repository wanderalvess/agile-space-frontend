'use client';

/**
 * "Meu espaço › Notificações": todos os tipos de aviso do portal numa lista, com a chave de ligar e desligar no sino.
 * Cada escolha é gravada na hora. Os essenciais (convite, pedido de vínculo, suporte) ficam sempre ligados e dizem
 * por quê; os escolhidos por squad (horas, discrepâncias) apontam para "Minhas squads", logo abaixo nesta mesma tela.
 * "Horas no Jira" é só da liderança: some para quem não lidera nenhuma squad (se não der para saber, continua aparecendo).
 */

import { useEffect, useState } from 'react';
import Link from 'next/link';
import { PAGE_CARD } from '@/components/page';
import { Switch } from '@/components/ui/switch';
import { groupItems, type NotificationPreferenceItem } from '@/lib/notification-preferences';
import { cn } from '@/lib/utils';
import { meusAvisosApi } from './meus-avisos-api';
import { notificationPreferencesApi } from './notification-preferences-api';

/** Tipos que só a liderança de alguma squad recebe. */
const SO_LIDERANCA = new Set(['HORAS', 'ACOES']);

/** Tipos que, além do sino, vão para o Google Chat pessoal quando ele está ligado (os lembretes pessoais também vão). */
const VAI_PARA_O_CHAT = new Set(['DISCREPANCIAS', 'RETROSPECTIVA_ANO']);

/** `gerenciadoEm` é uma âncora desta tela (ex.: "minhas-squads") ou, em servidor antigo, um caminho. */
function isAnchor(where: string): boolean {
  return !where.startsWith('/');
}

function elsewhereHref(where: string): string {
  return isAnchor(where) ? `#${where}` : where;
}

type Load = { kind: 'loading' } | { kind: 'error'; message: string } | { kind: 'ready'; items: NotificationPreferenceItem[] };

export function NotificationSettings() {
  const [load, setLoad] = useState<Load>({ kind: 'loading' });
  const [attempt, setAttempt] = useState(0);
  const [saving, setSaving] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  // null = ainda não se sabe (ou falhou): na dúvida, mostra tudo.
  const [lideraAlguma, setLideraAlguma] = useState<boolean | null>(null);

  useEffect(() => {
    let alive = true;
    meusAvisosApi.squads().then(
      (d) => { if (alive && Array.isArray(d?.squads)) setLideraAlguma(d.squads.some((s) => s.lidero)); },
      () => { /* sem a lista de squads, fica tudo visível */ },
    );
    return () => { alive = false; };
  }, []);

  useEffect(() => {
    let alive = true;
    notificationPreferencesApi.list().then(
      (items) => { if (alive) setLoad({ kind: 'ready', items }); },
      (e: unknown) => { if (alive) setLoad({ kind: 'error', message: (e as Error)?.message || 'Não foi possível carregar as suas notificações.' }); },
    );
    return () => { alive = false; };
  }, [attempt]);

  async function toggle(tipo: string, ativo: boolean, onde: 'sino' | 'aparelho' = 'sino') {
    setSaving(onde === 'sino' ? tipo : `${tipo}:aparelho`);
    setError(null);
    try {
      setLoad({ kind: 'ready', items: await (onde === 'sino' ? notificationPreferencesApi.set(tipo, ativo) : notificationPreferencesApi.setNoAparelho(tipo, ativo)) });
    } catch (e) {
      setError((e as Error)?.message || 'Não foi possível salvar a escolha.');
    } finally {
      setSaving(null);
    }
  }

  // Servidor antigo não manda o campo: a coluna nem aparece.
  const comAparelho = load.kind === 'ready' && load.items.some((i) => typeof i.noAparelho === 'boolean');

  let body: React.ReactNode;
  if (load.kind === 'loading') {
    body = <p aria-busy="true" className="text-sm text-muted-foreground">Carregando as suas notificações…</p>;
  } else if (load.kind === 'error') {
    body = (
      <div className="flex flex-wrap items-center gap-3">
        <p role="alert" className="min-w-0 break-words text-sm text-muted-foreground">{load.message}</p>
        <button
          type="button"
          onClick={() => { setLoad({ kind: 'loading' }); setAttempt((n) => n + 1); }}
          className="inline-flex h-9 items-center rounded-lg border border-border px-3 text-sm font-semibold hover:bg-accent focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring max-sm:h-11"
        >
          Tentar de novo
        </button>
      </div>
    );
  } else {
    body = (
      <div className="flex flex-col gap-5">
        <div aria-hidden="true" className="flex justify-end gap-3 border-b border-border pb-2 text-xs font-semibold text-muted-foreground max-sm:hidden">
          <span className="w-24 text-center">Google Chat</span>
          {comAparelho && <span className="w-20 text-center">Aparelho</span>}
          <span className="w-36 text-right">Sino</span>
        </div>
        {error && <p role="alert" className="break-words text-sm text-destructive">{error}</p>}
        {groupItems(lideraAlguma === false ? load.items.filter((i) => !SO_LIDERANCA.has(i.tipo)) : load.items).map((g) => (
          <section key={g.grupo} aria-label={g.label} className="flex flex-col">
            <h4 className="mb-1 text-sm font-bold text-foreground">{g.label}</h4>
            <ul className="flex flex-col divide-y divide-border/60">
              {g.items.map((i) => {
                const fixed = i.essencial;
                const elsewhere = !!i.gerenciadoEm;
                const id = `notif-${i.tipo}`;
                return (
                  <li key={i.tipo} className="flex flex-wrap items-start justify-between gap-3 py-3">
                    <div className={cn('min-w-0 flex-1', comAparelho && 'max-sm:basis-full')}>
                      <label htmlFor={elsewhere ? undefined : id} className={cn('text-sm font-semibold text-foreground', !fixed && !elsewhere && 'cursor-pointer')}>
                        {i.titulo}
                      </label>
                      <p className="break-words text-[13px] text-muted-foreground">{i.descricao}</p>
                    </div>
                    <span className="w-24 shrink-0 text-center text-[13px] text-muted-foreground max-sm:hidden">
                      <span className="sr-only">Google Chat: </span>{VAI_PARA_O_CHAT.has(i.tipo) ? 'Também' : 'Não vai'}
                    </span>
                    {comAparelho && (
                      // Desligado no sino, o aviso nem é criado: não há o que mandar ao aparelho.
                      <span className="flex shrink-0 items-center gap-2 sm:w-20 sm:justify-center">
                        <span aria-hidden="true" className="text-[13px] text-muted-foreground sm:hidden">No aparelho</span>
                        <Switch
                          checked={!!i.noAparelho && (i.ativo || elsewhere)}
                          disabled={saving === `${i.tipo}:aparelho` || (!i.ativo && !elsewhere)}
                          onCheckedChange={(v) => void toggle(i.tipo, v, 'aparelho')}
                          aria-label={`${i.titulo}: no aparelho`}
                        />
                      </span>
                    )}
                    <span className="flex shrink-0 items-center justify-end gap-2 sm:w-36">
                    {comAparelho && !fixed && !elsewhere && <span aria-hidden="true" className="text-[13px] text-muted-foreground sm:hidden">No sino</span>}
                    {elsewhere ? (
                      <Link
                        href={elsewhereHref(i.gerenciadoEm as string)}
                        className="inline-flex h-9 shrink-0 items-center rounded-lg border border-border px-3 text-sm font-semibold hover:bg-accent focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring max-sm:h-11"
                      >
                        {isAnchor(i.gerenciadoEm as string) ? 'Escolher por squad' : 'Escolher lá'}
                      </Link>
                    ) : fixed ? (
                      <span className="shrink-0 rounded-full border border-border px-2.5 py-0.5 text-xs font-medium text-muted-foreground">Sempre ligado</span>
                    ) : (
                      <Switch id={id} checked={i.ativo} disabled={saving === i.tipo} onCheckedChange={(v) => void toggle(i.tipo, v)} aria-label={i.titulo} />
                    )}
                    </span>
                  </li>
                );
              })}
            </ul>
          </section>
        ))}
      </div>
    );
  }

  return (
    <section className={cn(PAGE_CARD, 'flex min-w-0 flex-col p-5')} aria-label="Minhas notificações">
      <div className="mb-3">
        <h3 className="text-base font-bold text-foreground">Notificações</h3>
        <p className="text-[13px] text-muted-foreground">
          Escolha o que chega no seu sino e no aparelho (se você ligou os avisos nele) e veja o que vai também para o seu Google Chat. A escolha vale na hora. Avisos essenciais ficam sempre ligados, e os que dependem da squad você escolhe por squad em Minhas squads, logo abaixo.
        </p>
      </div>
      {body}
    </section>
  );
}
