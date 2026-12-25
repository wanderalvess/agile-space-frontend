'use client';

import { useCallback, useEffect, useState } from 'react';
import { useSearchParams } from 'next/navigation';
import { useActiveSquad } from '@/hooks/useActiveSquad';
import { anoDaTela, type HistoriaDaSquad } from '@/lib/nosso-ano';
import { nossoAnoApi } from './nosso-ano-api';

export const linkNossoAno = (caminho: '' | '/montar' | '/frase' | '/imagem', ano: number, squad?: string) =>
  `/nosso-ano${caminho}?ano=${ano}${squad ? `&squad=${encodeURIComponent(squad)}` : ''}`;

/** Ano e squad da tela: o endereço manda; sem ele, o ano da vez e a squad ativa. */
export function useAnoESquad() {
  const busca = useSearchParams();
  const ativa = useActiveSquad();
  const [agora] = useState(() => new Date());
  return { ano: anoDaTela(busca?.get('ano'), agora), squad: busca?.get('squad')?.trim() || ativa.squadId, pedida: busca?.get('squad')?.trim() || null, ativa: ativa.squadId };
}

/** Lê a história da squad. `historia` undefined = carregando; `erro` traz o motivo em português. */
export function useHistoria(ano: number, squad: string) {
  const [estado, setEstado] = useState<{ chave: string; h?: HistoriaDaSquad; erro?: string }>({ chave: '' });
  const [vez, setVez] = useState(0);
  const chave = `${ano}|${squad}|${vez}`;
  useEffect(() => {
    if (!squad) return;
    let vivo = true;
    nossoAnoApi.historia(ano, squad).then(
      (h) => vivo && setEstado({ chave, h }),
      (e: unknown) => vivo && setEstado({ chave, erro: e instanceof Error ? e.message : 'Não foi possível abrir a história.' }),
    );
    return () => { vivo = false; };
  }, [ano, squad, chave]);
  const valendo = estado.chave === chave ? estado : undefined;
  const tentarDeNovo = useCallback(() => setVez((v) => v + 1), []);
  const trocar = useCallback((h: HistoriaDaSquad) => setEstado((e) => ({ ...e, h, erro: undefined })), []);
  return { historia: valendo?.h, erro: valendo?.erro, tentarDeNovo, trocar };
}
