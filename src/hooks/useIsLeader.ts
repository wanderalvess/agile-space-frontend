'use client';

import { useSyncExternalStore } from 'react';
import { EMPTY_MEMBERSHIPS_STATE, getMembershipsState, subscribeMemberships } from '@/lib/memberships-store';

const getServerSnapshot = () => EMPTY_MEMBERSHIPS_STATE;

/**
 * A pessoa tem papel de liderança em alguma squad (vínculo com `leadership`)? Lê o cache compartilhado de vínculos, que o
 * cabeçalho já carrega, sem depender do AuthContext: pode ser usado em qualquer componente. Antes de os vínculos chegarem
 * (ou com backend sem o endpoint) devolve `false`, e os módulos só para liderança ficam escondidos.
 */
export function useIsLeader(): boolean {
  const snap = useSyncExternalStore(subscribeMemberships, getMembershipsState, getServerSnapshot);
  return !!snap.data?.memberships.some((m) => m.leadership);
}
