import { Suspense } from 'react';
import { MontagemDaHistoria } from '@/components/nosso-ano/MontagemDaHistoria';

export default function Page() {
  return <Suspense fallback={null}><MontagemDaHistoria /></Suspense>;
}
