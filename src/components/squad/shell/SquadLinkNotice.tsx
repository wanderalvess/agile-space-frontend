'use client';

import Link from 'next/link';
import { Info, Loader2, X } from 'lucide-react';
import { Card } from '@/components/ui/card';
import type { SquadFromLink } from '@/components/squad/shell/useSquadFromLink';

/**
 * O que aconteceu com a squad do link (`?squadId=`): trocando, trocada, não é da pessoa ou falhou. Nada quando o link
 * não trouxe squad ou já era a ativa.
 */
export function SquadLinkNotice({ state, onDismiss }: { state: SquadFromLink; onDismiss: () => void }) {
  if (state.status === 'idle') return null;
  if (state.status === 'switching') {
    return (
      <Card className="flex items-center gap-2 p-4 text-sm text-muted-foreground" role="status">
        <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
        Abrindo a squad {state.squadId} do link que você seguiu…
      </Card>
    );
  }
  if (state.status === 'switched') {
    return (
      <div role="status" className="flex items-start gap-2 rounded-xl border border-primary/30 bg-primary/5 px-4 py-3 text-sm text-foreground">
        <Info className="mt-0.5 h-4 w-4 shrink-0 text-primary" aria-hidden="true" />
        <p className="min-w-0 flex-1">
          Você está na squad <strong>{state.squadName}</strong>. Abrimos a squad do link que você seguiu.
        </p>
        <button
          type="button"
          onClick={onDismiss}
          aria-label="Fechar o aviso de troca de squad"
          className="inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-md text-muted-foreground hover:bg-accent focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring max-sm:h-11 max-sm:w-11"
        >
          <X className="h-4 w-4" aria-hidden="true" />
        </button>
      </div>
    );
  }
  const notMember = state.status === 'not-member';
  return (
    <Card className="flex flex-col gap-2 p-6 text-sm" role="alert">
      <p className="font-semibold text-foreground">
        {notMember ? `Você não faz parte da squad ${state.squadId}.` : `Não foi possível abrir a squad ${state.squadId}.`}
      </p>
      <p className="text-muted-foreground">
        {notMember
          ? 'O link é de uma squad em que você não tem vínculo, então não abrimos outra no lugar. Peça acesso à liderança dela, se precisar.'
          : 'Tente de novo em instantes, ou troque de squad pelo seletor do cabeçalho.'}
      </p>
      <Link href="/squad" className="font-semibold text-primary hover:underline">Ir para a sua squad</Link>
    </Card>
  );
}
