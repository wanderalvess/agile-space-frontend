'use client';

import { usePathname, useRouter } from 'next/navigation';
import { useEffect, useRef, useState } from 'react';
import { useAuth } from '@/context/AuthContext';
import { useActiveSquad } from '@/hooks/useActiveSquad';
import { useMyMemberships } from '@/hooks/useMyMemberships';
import { findMembership } from '@/lib/memberships';

/**
 * A squad que veio no link (`?squadId=`), para as telas da área Squad abrirem na squad certa e não na ativa da sessão.
 * - É uma squad da pessoa e não é a ativa: troca a squad ativa (a mesma troca do seletor do cabeçalho) e avisa.
 * - Não é uma squad da pessoa: mostra isso, em vez de cair em outra squad sem dizer.
 * - É a ativa: nada muda.
 * Depois de resolver, o parâmetro sai do endereço (o resto da consulta fica). Lê `window.location` e não
 * `useSearchParams`, para não exigir Suspense nas páginas estáticas de Configurações.
 */
export type SquadFromLink =
  | { status: 'idle' }
  | { status: 'switching'; squadId: string }
  | { status: 'switched'; squadId: string; squadName: string }
  | { status: 'not-member'; squadId: string }
  | { status: 'failed'; squadId: string };

export const SQUAD_LINK_PARAM = 'squadId';

/** O `?squadId=` do endereço atual (vazio se não há). */
export function readSquadParam(search: string): string {
  return (new URLSearchParams(search).get(SQUAD_LINK_PARAM) ?? '').trim();
}

/** O endereço sem o `?squadId=`, mantendo o resto da consulta e o fragmento. */
export function withoutSquadParam(pathname: string, search: string, hash = ''): string {
  const params = new URLSearchParams(search);
  params.delete(SQUAD_LINK_PARAM);
  const rest = params.toString();
  return pathname + (rest ? `?${rest}` : '') + hash;
}

export function useSquadFromLink(): { state: SquadFromLink; dismiss: () => void } {
  const pathname = usePathname() ?? '';
  const router = useRouter();
  const { switchProject } = useAuth();
  const { memberships, settled } = useMyMemberships();
  const { squadId: activeId } = useActiveSquad();
  const [state, setState] = useState<SquadFromLink>({ status: 'idle' });
  const handled = useRef<string>('');

  useEffect(() => {
    if (typeof window === 'undefined') return;
    const wanted = readSquadParam(window.location.search);
    if (!wanted || !settled) return;
    const key = `${pathname}|${wanted}`;
    if (handled.current === key) return;
    handled.current = key;
    const clean = () => router.replace(withoutSquadParam(pathname, window.location.search, window.location.hash), { scroll: false });

    const own = findMembership(memberships, wanted);
    if (!own) {
      setState({ status: 'not-member', squadId: wanted });
      return;
    }
    if (own.projectId.toLowerCase() === (activeId ?? '').toLowerCase()) {
      clean();
      return;
    }
    setState({ status: 'switching', squadId: own.projectId });
    switchProject(own.projectId)
      .then(() => {
        setState({ status: 'switched', squadId: own.projectId, squadName: own.projectName || own.projectId });
        clean();
      })
      .catch(() => setState({ status: 'failed', squadId: own.projectId }));
  }, [pathname, settled, memberships, activeId, switchProject, router]);

  return { state, dismiss: () => setState({ status: 'idle' }) };
}
