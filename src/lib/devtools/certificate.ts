import forge from 'node-forge';
import { plural } from '@/lib/plural';

/**
 * Leitura de certificado X.509 no navegador (nada é enviado). O node-forge só sabe ler chave RSA e lança erro com as
 * outras; a maioria dos sites hoje usa EC. Por isso a chave é lida aqui, direto do ASN.1, e o resto fica com ele.
 */

export interface CertificateInfo {
  subject: string;
  issuer: string;
  selfSigned: boolean;
  serial: string;
  notBefore: Date;
  notAfter: Date;
  signatureAlgorithm: string;
  publicKey: string;
  sans: string[];
  keyUsage: string[];
  isCA: boolean | null;
  sha256: string;
  sha1: string;
}

export type CertificateState = 'ok' | 'soon' | 'expired' | 'future';
const DAY = 86_400_000;

const CURVES: Record<string, string> = {
  '1.2.840.10045.3.1.7': 'P-256',
  '1.3.132.0.34': 'P-384',
  '1.3.132.0.35': 'P-521',
  '1.3.132.0.10': 'secp256k1',
};
const KEY_ALGORITHMS: Record<string, string> = {
  '1.2.840.10045.2.1': 'EC',
  '1.3.101.112': 'Ed25519',
  '1.3.101.113': 'Ed448',
  '1.2.840.10040.4.1': 'DSA',
};
/** Assinaturas que a lista do node-forge não conhece. */
const SIGNATURES: Record<string, string> = {
  '1.2.840.10045.4.1': 'ecdsa-with-SHA1',
  '1.2.840.10045.4.3.1': 'ecdsa-with-SHA224',
  '1.2.840.10045.4.3.2': 'ecdsa-with-SHA256',
  '1.2.840.10045.4.3.3': 'ecdsa-with-SHA384',
  '1.2.840.10045.4.3.4': 'ecdsa-with-SHA512',
  '1.3.101.112': 'Ed25519',
  '1.3.101.113': 'Ed448',
};

const colon = (hex: string) => hex.toUpperCase().match(/.{1,2}/g)?.join(':') ?? hex;

function dn(attrs: forge.pki.CertificateField[]): string {
  return attrs
    .map((a) => {
      const raw = String(a.value ?? '');
      let value = raw;
      // O nome vem em bytes UTF-8; sem decodificar, "São Paulo" aparecia como "SÃ£o Paulo".
      if ((a.valueTagClass as unknown as number) === forge.asn1.Type.UTF8) {
        try { value = forge.util.decodeUtf8(raw); } catch { /* bytes fora do padrão: mostra como veio */ }
      }
      return `${a.shortName ?? a.name ?? a.type}=${value}`;
    })
    .join(', ');
}

const list = (node: forge.asn1.Asn1): forge.asn1.Asn1[] => (Array.isArray(node.value) ? node.value : []);
const oidOf = (node: forge.asn1.Asn1 | undefined) => (node && typeof node.value === 'string' ? forge.asn1.derToOid(node.value) : '');

/** Um campo RSA qualquer, só para o node-forge aceitar o certificado; nunca é mostrado. */
function placeholderKey(): forge.asn1.Asn1 {
  const n = new forge.jsbn.BigInteger('10001', 16);
  return forge.pki.publicKeyToAsn1(forge.pki.setRsaPublicKey(n, n));
}

export function inspectCertificate(pem: string): CertificateInfo {
  const block = forge.pem.decode(pem).find((m) => /CERTIFICATE$/.test(m.type) && !/REQUEST/.test(m.type));
  if (!block) throw new Error('sem certificado');
  const asn1 = forge.asn1.fromDer(block.body);

  const tbs = list(list(asn1)[0]);
  const hasVersion = tbs[0]?.tagClass === forge.asn1.Class.CONTEXT_SPECIFIC;
  const keyIndex = hasVersion ? 6 : 5;
  const algorithm = list(list(tbs[keyIndex])[0]);
  const keyOid = oidOf(algorithm[0]);

  let publicKey: string;
  if (keyOid === forge.pki.oids.rsaEncryption) {
    publicKey = '';
  } else {
    const curve = keyOid === '1.2.840.10045.2.1' ? oidOf(algorithm[1]) : '';
    publicKey = [KEY_ALGORITHMS[keyOid] ?? `Algoritmo ${keyOid}`, curve && (CURVES[curve] ?? `curva ${curve}`)].filter(Boolean).join(' ');
    tbs[keyIndex] = placeholderKey();
  }
  const cert = forge.pki.certificateFromAsn1(asn1);
  if (!publicKey) publicKey = `RSA ${(cert.publicKey as forge.pki.rsa.PublicKey).n.bitLength()} bits`;

  const sans: string[] = [];
  const keyUsage: string[] = [];
  let isCA: boolean | null = null;
  for (const ext of cert.extensions as Array<Record<string, unknown>>) {
    if (ext.name === 'subjectAltName') {
      for (const an of (ext.altNames as Array<{ type: number; value?: string; ip?: string }>) ?? []) {
        // 2=DNS, 7=IP (value são os bytes; ip é o texto), 1=e-mail, 6=URI
        const label = an.type === 2 ? 'DNS' : an.type === 7 ? 'IP' : an.type === 1 ? 'E-mail' : an.type === 6 ? 'URI' : null;
        sans.push(label ? `${label}: ${(an.type === 7 ? an.ip : an.value) ?? ''}` : 'Outro tipo de nome');
      }
    } else if (ext.name === 'keyUsage') {
      for (const k of ['digitalSignature', 'nonRepudiation', 'keyEncipherment', 'dataEncipherment', 'keyAgreement', 'keyCertSign', 'cRLSign']) if (ext[k]) keyUsage.push(k);
    } else if (ext.name === 'basicConstraints') {
      isCA = Boolean(ext.cA);
    }
  }

  const subject = dn(cert.subject.attributes);
  const issuer = dn(cert.issuer.attributes);
  const oid = cert.siginfo?.algorithmOid ?? cert.signatureOid;
  return {
    subject,
    issuer,
    selfSigned: subject === issuer,
    serial: colon(cert.serialNumber),
    notBefore: cert.validity.notBefore,
    notAfter: cert.validity.notAfter,
    signatureAlgorithm: (forge.pki.oids as Record<string, string>)[oid] ?? SIGNATURES[oid] ?? oid,
    publicKey,
    sans,
    keyUsage,
    isCA,
    // Dos bytes originais: é a impressão digital que o navegador e o openssl mostram.
    sha256: colon(forge.md.sha256.create().update(block.body).digest().toHex()),
    sha1: colon(forge.md.sha1.create().update(block.body).digest().toHex()),
  };
}

/** Situação na data informada, com a frase do selo. "Válido" aqui é só o prazo: a cadeia não é conferida. */
export function certificateStatus(info: Pick<CertificateInfo, 'notBefore' | 'notAfter'>, now = new Date()): { state: CertificateState; label: string } {
  const t = now.getTime();
  if (t < info.notBefore.getTime()) {
    return { state: 'future', label: `Ainda não vale: começa em ${plural(Math.ceil((info.notBefore.getTime() - t) / DAY), 'dia')}` };
  }
  if (t > info.notAfter.getTime()) {
    const days = Math.floor((t - info.notAfter.getTime()) / DAY);
    return { state: 'expired', label: days === 0 ? 'Expirou hoje' : `Expirado há ${plural(days, 'dia')}` };
  }
  const days = Math.floor((info.notAfter.getTime() - t) / DAY);
  if (days <= 30) return { state: 'soon', label: days === 0 ? 'Expira em menos de 1 dia' : `Expira em ${plural(days, 'dia')}` };
  return { state: 'ok', label: `No prazo · ${plural(days, 'dia')}` };
}
