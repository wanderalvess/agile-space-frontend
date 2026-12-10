import React from 'react';
import { cleanup, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it } from 'vitest';
import { Modal } from '../Modal';

afterEach(cleanup);

describe('Modal: altura e rolagem', () => {
  it('usa até 94% da altura da tela e o corpo rolável leva a sombra de "tem mais abaixo"', () => {
    render(<Modal open onOpenChange={() => {}} title="Nova sessão"><p>conteúdo</p></Modal>);
    const dialog = screen.getByRole('dialog');
    expect(dialog.className).toContain('max-h-[min(94dvh,60rem)]');
    expect(dialog.className).not.toContain('min-h-[min(94dvh');
    const body = screen.getByText('conteúdo').parentElement!;
    expect(body.className).toContain('modal-scroll');
    expect(body.className).toContain('overflow-y-auto');
  });

  it('stableHeight dá uma altura mínima para o modal não encolher ao trocar de aba', () => {
    render(<Modal open onOpenChange={() => {}} title="Com abas" stableHeight><p>aba</p></Modal>);
    expect(screen.getByRole('dialog').className).toContain('min-h-[min(94dvh,40rem)]');
  });
});
