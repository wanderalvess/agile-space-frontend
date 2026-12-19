'use client';

import { useCallback } from 'react';
import { useUserContext } from '@/context/UserContext';

/** Linhas da ficha "Minha identidade" (modal do perfil e Meu espaço › Conta › Perfil). */
export type ProfileRowId = 'cargo' | 'squads' | 'jira' | 'senha' | 'aparencia';

/**
 * Linha que a ficha abre ao montar. Quem leva a pessoa ao perfil por causa de um motivo (ex.: falta o token do Jira) pede a
 * linha certa, em vez de deixar tudo recolhido e a pessoa procurar. Vale uma vez: a ficha consome o pedido ao abrir.
 */
let pendingRow: ProfileRowId | null = null;

export function requestProfileRow(row: ProfileRowId | null) {
  pendingRow = row;
}

export function takeProfileRow(): ProfileRowId | null {
  const row = pendingRow;
  pendingRow = null;
  return row;
}

/** Abre o perfil (modal "Minha identidade"), opcionalmente já numa linha: `openProfile('jira')`. */
export function useOpenProfile() {
  const { setIsEditProfileOpen } = useUserContext();
  return useCallback(
    (row?: ProfileRowId) => {
      requestProfileRow(row ?? null);
      setIsEditProfileOpen(true);
    },
    [setIsEditProfileOpen],
  );
}
