import forge from 'node-forge';
import { describe, expect, it } from 'vitest';
import { certificateStatus, inspectCertificate } from '../certificate';

// Certificado EC (P-256) descartável, gerado com o openssl só para este teste. A chave privada não existe mais.
const EC_PEM = `
-----BEGIN CERTIFICATE-----
MIIB3DCCAYGgAwIBAgIUd1uo46Hu4Yq8OcqkmujKrtf1S4YwCgYIKoZIzj0EAwIw
VTELMAkGA1UEBhMCQlIxEzARBgNVBAgMClPDo28gUGF1bG8xFzAVBgNVBAoMDkV4
ZW1wbG8gQcOnw6NvMRgwFgYDVQQDDA9lYy5leGVtcGxvLnRlc3QwHhcNMjYxMjIz
MDQxMzUxWhcNMzYxMjIwMDQxMzUxWjBVMQswCQYDVQQGEwJCUjETMBEGA1UECAwK
U8OjbyBQYXVsbzEXMBUGA1UECgwORXhlbXBsbyBBw6fDo28xGDAWBgNVBAMMD2Vj
LmV4ZW1wbG8udGVzdDBZMBMGByqGSM49AgEGCCqGSM49AwEHA0IABKQL1QsTytf+
7IwXpcuMisYiGCNa080yu/P0sznqCKWc7uDS27fH7MEzTxVx+jOIXpcWNRQ4SY+d
9BJTKXqrprSjLzAtMCAGA1UdEQQZMBeCD2VjLmV4ZW1wbG8udGVzdIcECgAAATAJ
BgNVHRMEAjAAMAoGCCqGSM49BAMCA0kAMEYCIQCd9zj2fLQw2RS/gernAwQH0+uR
5HXS+RvjsSBLCgN5IwIhAJoiElFie+mjC1mm9Ld1liWIvNd838A0lKpPifd+Jdbc
-----END CERTIFICATE-----
`;

describe('inspectCertificate', () => {
  it('lê certificado de curva elíptica, com acento no nome, SAN e a impressão digital do openssl', () => {
    const info = inspectCertificate(EC_PEM);
    expect(info.publicKey).toBe('EC P-256');
    expect(info.signatureAlgorithm).toBe('ecdsa-with-SHA256');
    expect(info.subject).toBe('C=BR, ST=São Paulo, O=Exemplo Ação, CN=ec.exemplo.test');
    expect(info.selfSigned).toBe(true);
    expect(info.isCA).toBe(false);
    expect(info.sans).toEqual(['DNS: ec.exemplo.test', 'IP: 10.0.0.1']);
    expect(info.sha256).toBe('AA:ED:EC:2D:C3:61:2C:34:97:29:46:60:DC:EB:16:0A:C1:C0:98:6B:50:26:40:26:40:DF:98:A0:7D:AB:03:E5');
    expect(info.notAfter.toISOString()).toBe('2036-12-20T04:13:51.000Z');
  });

  it('continua lendo RSA e recusa texto que não é certificado', () => {
    const keys = forge.pki.rsa.generateKeyPair(512);
    const cert = forge.pki.createCertificate();
    cert.publicKey = keys.publicKey;
    cert.serialNumber = '01';
    cert.setSubject([{ name: 'commonName', value: 'rsa.test' }]);
    cert.setIssuer([{ name: 'commonName', value: 'ca.test' }]);
    cert.sign(keys.privateKey, forge.md.sha256.create());
    const info = inspectCertificate(forge.pki.certificateToPem(cert));
    expect(info.publicKey).toBe('RSA 512 bits');
    expect(info.signatureAlgorithm).toBe('sha256WithRSAEncryption');
    expect(info.selfSigned).toBe(false);
    expect(() => inspectCertificate('-----BEGIN CERTIFICATE-----\nAAAA\n-----END CERTIFICATE-----')).toThrow();
  });
});

describe('certificateStatus', () => {
  const info = { notBefore: new Date('2026-01-10T00:00:00Z'), notAfter: new Date('2026-06-10T00:00:00Z') };
  it.each([
    ['2026-01-08T12:00:00Z', 'future', 'Ainda não vale: começa em 2 dias'],
    ['2026-02-01T00:00:00Z', 'ok', 'No prazo · 129 dias'],
    ['2026-06-08T12:00:00Z', 'soon', 'Expira em 1 dia'],
    ['2026-06-09T12:00:00Z', 'soon', 'Expira em menos de 1 dia'],
    ['2026-06-10T01:00:00Z', 'expired', 'Expirou hoje'],
    ['2026-06-11T01:00:00Z', 'expired', 'Expirado há 1 dia'],
  ])('%s: %s', (now, state, label) => {
    expect(certificateStatus(info, new Date(now))).toEqual({ state, label });
  });
});
