'use client';

import { createContext, useContext } from 'react';

/**
 * Marca uma tela que roda DENTRO de outra casca (a da Squad): o `PageShell` dela não repete cabeçalho e rodapé,
 * e o `PageHeader` vira o título da seção, sem migalha nem ícone do módulo.
 */
const EmbeddedPageContext = createContext(false);

export const EmbeddedPageProvider = EmbeddedPageContext.Provider;

export function useEmbeddedPage(): boolean {
  return useContext(EmbeddedPageContext);
}
