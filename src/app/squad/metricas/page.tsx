import { Suspense } from 'react';
import { LoadingScreen } from '@/components/layout/LoadingScreen';
import { SquadHub } from '@/components/squad/hub/SquadHub';

export default function SquadHubMetricasPage() {
  return (
    <Suspense fallback={<LoadingScreen />}>
      <SquadHub tab="metricas" />
    </Suspense>
  );
}
