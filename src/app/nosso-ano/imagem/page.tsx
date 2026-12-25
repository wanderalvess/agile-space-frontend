import { Suspense } from 'react';
import { LevarParaGrupo } from '@/components/nosso-ano/LevarParaGrupo';

export default function Page() {
  return <Suspense fallback={null}><LevarParaGrupo /></Suspense>;
}
