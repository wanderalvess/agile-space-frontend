import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import dns from 'dns';
import { isPrivateOrReservedIp, resolveSafeHost } from '../ssrf-guard';

const lookup = vi.spyOn(dns.promises, 'lookup');

beforeEach(() => {
  lookup.mockResolvedValue([{ address: '93.184.216.34', family: 4 }] as never);
});
afterEach(() => lookup.mockReset());

describe('resolveSafeHost', () => {
  it.each([
    '127.0.0.1#@publico.com',
    '127.0.0.1?@publico.com',
    '127.0.0.1\\@publico.com',
    'https://127.0.0.1#@publico.com',
    'publico.com@127.0.0.1',
    'publico.com?x=',
    'publico.com#x',
    'pub lico.com',
  ])('recusa %s: o guarda e o fetch leriam destinos diferentes', async (raw) => {
    await expect(resolveSafeHost(raw)).rejects.toThrow();
  });

  it.each(['127.1', '2130706433', '0x7f.0.0.1', '[::1]', '[::ffff:127.0.0.1]', '[::ffff:7f00:1]', 'localhost.', 'x.localhost', 'servidor.internal', '100.64.0.1'])(
    'recusa o endereço interno %s mesmo escrito de outro jeito',
    async (raw) => {
      await expect(resolveSafeHost(raw)).rejects.toThrow('não permitido');
    },
  );

  it('recusa o nome que resolve para um IP interno, ainda que só um deles', async () => {
    lookup.mockResolvedValue([{ address: '93.184.216.34', family: 4 }, { address: 'fd00::1', family: 6 }] as never);
    await expect(resolveSafeHost('publico.com')).rejects.toThrow('não permitido');
  });

  it('devolve o endereço normalizado, com porta e caminho, sem barra no fim', async () => {
    await expect(resolveSafeHost(' https://TDN.Publico.com/ ')).resolves.toBe('tdn.publico.com');
    await expect(resolveSafeHost('publico.com:8443/wiki/')).resolves.toBe('publico.com:8443/wiki');
  });
});

describe('isPrivateOrReservedIp', () => {
  it.each(['0.0.0.0', '10.1.1.1', '172.16.0.1', '192.168.0.1', '169.254.169.254', '198.18.0.1', '224.0.0.1', '255.255.255.255', '::', '::1', 'fe80::1', 'fc00::1', 'ff02::1', '64:ff9b::a00:1', '2002:7f00:1::', 'nada'])('%s é interno', (ip) => {
    expect(isPrivateOrReservedIp(ip)).toBe(true);
  });
  it.each(['8.8.8.8', '172.32.0.1', '100.128.0.1', '2606:4700::1111', '::ffff:8.8.8.8'])('%s é público', (ip) => {
    expect(isPrivateOrReservedIp(ip)).toBe(false);
  });
});
