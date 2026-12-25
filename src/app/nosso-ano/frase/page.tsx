import { Suspense } from 'react';
import { MinhaFrase } from '@/components/nosso-ano/MinhaFrase';

export default function Page() {
  return <Suspense fallback={null}><MinhaFrase /></Suspense>;
}
