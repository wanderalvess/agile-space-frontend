/**
 * O aviso de "só a liderança" tem uma frase só em todo o portal: "Só a liderança da squad vê …" para o que é
 * de leitura e "Só a liderança da squad altera …" para o que se edita. O complemento diz o quê.
 */
export const leadershipOnlyView = (what = 'isto') => `Só a liderança da squad vê ${what}.`;
export const leadershipOnlyEdit = (what = 'isto') => `Só a liderança da squad altera ${what}.`;
