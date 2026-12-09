'use client';

import React, { useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { SurveyBuilder } from '@/components/surveys/SurveyBuilder';
import { Button } from '@/components/ui/button';
import { useToast } from '@/hooks/use-toast';
import { errorMessage } from '@/lib/ceremony-api';
import { cleanSurvey, emptySurvey, hasErrors, validateSurvey, type SurveyErrors } from '@/lib/survey-form';
import { surveysApi } from '@/lib/surveys-api';

export default function NewSurveyPage() {
  const router = useRouter();
  const { toast } = useToast();
  const [survey, setSurvey] = useState(emptySurvey);
  const [errors, setErrors] = useState<SurveyErrors>({ byQuestion: {} });
  const [saving, setSaving] = useState(false);

  const publish = async () => {
    const found = validateSurvey(survey);
    setErrors(found);
    if (hasErrors(found)) return;
    setSaving(true);
    try {
      const created = await surveysApi.create(cleanSurvey(survey));
      router.push(`/pesquisas/${created.id}`);
    } catch (e) {
      toast({ variant: 'destructive', title: 'Não foi possível criar', description: errorMessage(e, 'Tente de novo em instantes.') });
      setSaving(false);
    }
  };

  return (
    <main className="mx-auto flex w-full max-w-6xl flex-col gap-4 px-4 py-6">
      <header className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <p className="text-xs text-muted-foreground"><Link href="/health-check" className="underline-offset-2 hover:underline">Radar de clima</Link> / <Link href="/pesquisas" className="underline-offset-2 hover:underline">Pesquisas livres</Link> / Nova</p>
          <h1 className="text-xl font-bold">Nova pesquisa</h1>
        </div>
        <Button size="lg" onClick={publish} disabled={saving}>{saving ? 'Criando...' : 'Criar e abrir o link'}</Button>
      </header>
      <SurveyBuilder value={survey} onChange={setSurvey} errors={errors} />
    </main>
  );
}
