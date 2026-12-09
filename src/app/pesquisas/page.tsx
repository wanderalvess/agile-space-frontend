'use client';

import React, { useEffect, useState } from 'react';
import Link from 'next/link';
import { Plus } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { IDENTIFICATION_LABEL } from '@/lib/survey-form';
import { surveysApi, type SurveyView } from '@/lib/surveys-api';

export default function SurveysPage() {
  const [items, setItems] = useState<SurveyView[] | null>(null);
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    surveysApi.list().then(setItems).catch(() => setFailed(true));
  }, []);

  return (
    <main className="mx-auto flex w-full max-w-5xl flex-col gap-4 px-4 py-6">
      <header className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <p className="text-xs text-muted-foreground"><Link href="/health-check" className="underline-offset-2 hover:underline">Radar de clima</Link> / Pesquisas livres</p>
          <h1 className="text-xl font-bold">Pesquisas livres</h1>
          <p className="text-sm text-muted-foreground">Colete opiniões sobre uma ferramenta, uma entrega ou o clima da squad, e mostre o resultado.</p>
        </div>
        <Button asChild size="lg"><Link href="/pesquisas/nova"><Plus /> Nova pesquisa</Link></Button>
      </header>

      {failed ? (
        <p role="alert" className="text-sm text-destructive">Não foi possível carregar as pesquisas.</p>
      ) : items === null ? (
        <p className="text-sm text-muted-foreground">Carregando...</p>
      ) : items.length === 0 ? (
        <section className="rounded-xl border border-border bg-card p-6">
          <h2 className="text-base font-bold">Você ainda não criou nenhuma pesquisa</h2>
          <p className="mt-1 text-sm text-muted-foreground">Crie uma em poucos minutos e mande o link para quem vai responder.</p>
        </section>
      ) : (
        <ul className="flex list-none flex-col gap-2 p-0">
          {items.map((s) => (
            <li key={s.id}>
              <Link href={`/pesquisas/${s.id}`} className="flex min-h-14 flex-wrap items-center justify-between gap-2 rounded-xl border border-border bg-card px-4 py-3 hover:bg-accent focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring">
                <span className="min-w-0 flex-1 basis-60 text-sm font-semibold">{s.title}</span>
                <span className="flex flex-wrap items-center gap-2 text-xs text-muted-foreground">
                  <span className="rounded-full bg-muted px-2.5 py-1">{IDENTIFICATION_LABEL[s.identification]}</span>
                  <span className="rounded-full bg-muted px-2.5 py-1">{s.status === 'open' ? 'Aberta' : 'Encerrada'}</span>
                  <span>{s.responseCount} {s.responseCount === 1 ? 'resposta' : 'respostas'}</span>
                </span>
              </Link>
            </li>
          ))}
        </ul>
      )}
    </main>
  );
}
