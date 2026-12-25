import { Suspense } from 'react';
import { MuralDaVirada } from '@/components/nosso-ano/MuralDaVirada';

export default function Page() {
  return <Suspense fallback={null}><MuralDaVirada /></Suspense>;
}
