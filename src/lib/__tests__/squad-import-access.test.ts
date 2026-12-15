import { describe, expect, it } from 'vitest';
import { canImportSquads } from '../squad-import-access';

describe('canImportSquads', () => {
  it('administrador importa, mesmo sem papel em squad', () => {
    expect(canImportSquads({ isAdmin: true, roleNames: [] })).toBe(true);
  });

  it('Agile Master e People Lead importam, em qualquer squad deles', () => {
    expect(canImportSquads({ isAdmin: false, roleNames: ['Developer', 'Agile Master'] })).toBe(true);
    expect(canImportSquads({ isAdmin: false, roleNames: ['people lead'] })).toBe(true);
    expect(canImportSquads({ isAdmin: false, roleNames: ['Scrum Master'] })).toBe(true);
  });

  it('Product Owner, Developer, QA e quem não tem papel não importam', () => {
    expect(canImportSquads({ isAdmin: false, roleNames: ['Product Owner', 'Developer', 'QA', undefined, null, ''] })).toBe(false);
    expect(canImportSquads({ isAdmin: false, roleNames: [] })).toBe(false);
  });
});
