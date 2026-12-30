import { changed, type DeployKey, invalid, isId } from './contracts';

// Only a public OpenSSH line belongs in this form. Strip the optional comment
// locally. The server enforces its instance's allowed algorithms and key sizes.
const supported =
  /^(?:ssh-(?:rsa|dss|ed25519|mldsa44-ed25519)|ecdsa-sha2-nistp(?:256|384|521)|sk-(?:ssh-ed25519|ecdsa-sha2-nistp256)@openssh\.com)$/;

export function publicLine(value: string) {
  if (
    typeof value !== 'string' ||
    value.length > 5000 ||
    /PRIVATE KEY|[\r\n]/i.test(value.trim())
  )
    return;
  const [algorithm, data] = value.trim().split(/[ \t]+/);
  if (
    !supported.test(algorithm) ||
    !data ||
    !/^[A-Za-z0-9+/]+={0,2}$/.test(data)
  )
    return;
  try {
    const binary = atob(data);
    const prefix = `\0\0\0${String.fromCharCode(algorithm.length)}${algorithm}`;
    if (!binary.startsWith(prefix) || binary.length <= prefix.length + 4)
      return;
    return {
      algorithm,
      line: `${algorithm} ${btoa(binary)}`,
      bytes: Uint8Array.from(binary, (c) => c.charCodeAt(0)),
    };
  } catch {
    return;
  }
}

export async function identifyPublicKey(value: string) {
  const parsed = publicLine(value);
  if (!parsed) throw invalid();
  // Fingerprints are for the user to compare with the public key on their host.
  const digest = await crypto.subtle.digest('SHA-256', parsed.bytes);
  const fingerprint =
    'SHA256:' +
    btoa(String.fromCharCode(...new Uint8Array(digest))).replace(/=+$/, '');
  return { algorithm: parsed.algorithm, key: parsed.line, fingerprint };
}

function date(value: unknown) {
  if (value == null) return null;
  if (typeof value !== 'string' || !Number.isFinite(Date.parse(value)))
    throw changed();
  return new Date(value).toISOString();
}

export interface WireKey {
  id: number;
  title: string;
  key: string;
  can_push: boolean;
  expires_at?: string | null;
  created_at: string;
  last_used_at?: string | null;
  fingerprint_sha256?: string | null;
  usage_type?: string;
}

export async function parseKey(value: WireKey): Promise<DeployKey> {
  if (
    !value ||
    !isId(value.id) ||
    typeof value.title !== 'string' ||
    !value.title.trim() ||
    typeof value.can_push !== 'boolean' ||
    value.usage_type === 'signing'
  )
    throw changed();
  const created = date(value.created_at);
  const reported = value.fingerprint_sha256;
  if (!created || (reported != null && typeof reported !== 'string'))
    throw changed();
  const parsed = publicLine(value.key);
  // A browser served over plain HTTP may have no Web Crypto. Listing and
  // revoking keys still work with GitLab's supplied SHA-256 fingerprint.
  const expected = reported?.replace(/^SHA256:/, '').replace(/=+$/, '');
  const fingerprint =
    parsed && globalThis.crypto?.subtle
      ? (await identifyPublicKey(parsed.line)).fingerprint
      : undefined;
  if (
    (expected && !/^[A-Za-z0-9+/]{43}$/.test(expected)) ||
    (fingerprint && expected && fingerprint !== `SHA256:${expected}`) ||
    (!fingerprint && !expected)
  )
    throw changed();
  return {
    id: value.id,
    title: value.title,
    write: value.can_push,
    algorithm: parsed?.algorithm ?? 'SSH',
    fingerprint: fingerprint ?? `SHA256:${expected}`,
    created,
    expires: date(value.expires_at),
    used: date(value.last_used_at),
  };
}
