import { Suspense } from 'react';
import { LoadingScreen } from '@/components/layout/LoadingScreen';
import { SquadHub } from '@/components/squad/hub/SquadHub';

export default function SquadHubQuadroPage() {
  return (
    <Suspense fallback={<LoadingScreen />}>
      <SquadHub tab="quadro" />
    </Suspense>
  );
}
