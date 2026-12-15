import { Suspense } from 'react';
import { LoadingScreen } from '@/components/layout/LoadingScreen';
import { SquadHub } from '@/components/squad/hub/SquadHub';

export default function SquadHubCronogramaPage() {
  return (
    <Suspense fallback={<LoadingScreen />}>
      <SquadHub tab="cronograma" />
    </Suspense>
  );
}
