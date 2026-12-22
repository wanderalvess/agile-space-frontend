'use client';

import { useState } from 'react';
import { useRouter } from 'next/navigation';
import { FIELD, ModalButton } from '@/components/room-kit';
import { PAGE_CARD } from '@/components/page/styles';
import { moduleLabel } from '@/lib/modules-registry';
import { readRitualJoin, type RitualKind } from '@/lib/ritual-join';
import { cn } from '@/lib/utils';

/** Um campo só para código ou link. O link de outro ritual abre a sala de lá; `onJoin` recebe o código deste. */
export function JoinRoomField({ ritual, onJoin }: { ritual: RitualKind; onJoin: (id: string) => void }) {
  const router = useRouter();
  const [value, setValue] = useState('');
  const reading = readRitualJoin(value, ritual);
  const invalid = reading.state === 'invalid';

  const submit = () => {
    if (reading.state !== 'ok') return;
    if (reading.kind === ritual) onJoin(reading.id);
    else router.push(reading.href);
  };

  return (
    <section aria-label="Entrar numa sala" className={cn(PAGE_CARD, 'flex flex-col justify-center gap-2 p-4 sm:px-5')}>
      <form noValidate onSubmit={(e) => { e.preventDefault(); submit(); }} className="flex flex-col gap-2">
        <label htmlFor="ritual-join" className="text-[13px] font-semibold">Entrar com o código ou link</label>
        <div className="flex gap-2">
          <input
            id="ritual-join"
            value={value}
            onChange={(e) => setValue(e.target.value)}
            placeholder="Cole aqui"
            autoComplete="off"
            spellCheck={false}
            aria-invalid={invalid}
            aria-describedby="ritual-join-help"
            className={cn(FIELD, 'h-11 min-w-0 flex-1 text-sm', invalid && 'border-red-500/60')}
          />
          <ModalButton type="submit" className="h-11 shrink-0 font-semibold" disabled={reading.state !== 'ok'}>Entrar</ModalButton>
        </div>
      </form>
      <p id="ritual-join-help" aria-live="polite" className={cn('m-0 break-words text-xs', invalid ? 'text-red-700 dark:text-red-300' : 'text-muted-foreground')}>
        {invalid ? (
          'Isso não parece um código nem um link de sala.'
        ) : reading.state === 'ok' && reading.fromLink ? (
          reading.kind === ritual ? (
            <>Código reconhecido no link: <span className="font-mono font-semibold text-foreground">{reading.id}</span></>
          ) : (
            <>Este link é de <strong className="text-foreground">{reading.kind ? moduleLabel(reading.kind) : 'pesquisa livre'}</strong>: Entrar abre lá.</>
          )
        ) : (
          'Vale para qualquer ritual: o link já diz qual é.'
        )}
      </p>
    </section>
  );
}
