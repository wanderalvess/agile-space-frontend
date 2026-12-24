'use client';

/** Sem tela: guarda o pedido de instalação do navegador e mantém os avisos deste aparelho com a pessoa certa. */

import { useEffect } from 'react';
import { useAuth } from '@/context/AuthContext';
import { ouvirInstalacao } from '@/lib/push/install';
import { conferirAoEntrar, marcarSaida } from '@/lib/push/push';

export function PushHost() {
  const { session, isLoading } = useAuth();
  const userId = session?.id;

  useEffect(() => ouvirInstalacao(), []);

  useEffect(() => {
    if (isLoading) return;
    if (!userId) marcarSaida();
    else conferirAoEntrar(userId).catch(() => { /* tenta de novo na próxima abertura */ });
  }, [isLoading, userId]);

  return null;
}
