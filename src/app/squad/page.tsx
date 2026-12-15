import { Suspense } from 'react';
import { redirect } from 'next/navigation';
import { LoadingScreen } from '@/components/layout/LoadingScreen';
import { SquadHub } from '@/components/squad/hub/SquadHub';
import { legacySquadRedirect } from '@/lib/squad-areas';

/**
 * Resumo da squad. O `/squad?tab=...` antigo (e `?settings=1`) segue valendo: cada atalho leva à rota da aba,
 * com os outros parâmetros preservados.
 */
export default async function SquadHubPage({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  const target = legacySquadRedirect(await searchParams);
  if (target) redirect(target);
  return (
    <Suspense fallback={<LoadingScreen />}>
      <SquadHub tab="resumo" />
    </Suspense>
  );
}
