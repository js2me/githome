import { address } from '@/shared/api/gitlab/endpoints/projects/badges/urls';
import { LocalizedError } from '@/shared/lib/i18n/localized-error';

const limit = 1024 * 1024;
const invalid = () => new LocalizedError('badges.imageError');
export async function loadBadgeImage(value: string, signal: AbortSignal) {
  const url = address(value, false);
  if (url?.protocol !== 'https:') throw invalid();
  signal.throwIfAborted();
  // Never use the authenticated GitLab client, a proxy or ambient cookies
  // when requesting an image specified by another user.
  const response = await fetch(url.href, {
    signal,
    method: 'GET',
    mode: 'cors',
    credentials: 'omit',
    referrerPolicy: 'no-referrer',
    cache: 'no-store',
    redirect: 'error',
  }).catch(() => {
    throw invalid();
  });
  const type =
    response.headers.get('content-type')?.split(';')[0].trim().toLowerCase() ??
    '';
  if (
    !response.ok ||
    !response.body ||
    response.redirected ||
    !/^image\/(?:png|jpeg|gif|webp|svg\+xml|avif)$/.test(type) ||
    Number(response.headers.get('content-length')) > limit
  ) {
    await response.body?.cancel().catch(() => undefined);
    throw invalid();
  }
  const reader = response.body.getReader();
  const bytes = new Uint8Array(limit);
  let length = 0;
  try {
    while (true) {
      const { done, value } = await reader.read();
      if (done) break;
      if (length + value.byteLength > limit) throw invalid();
      bytes.set(value, length);
      length += value.byteLength;
    }
    if (!length) throw invalid();
    return new Blob([bytes.slice(0, length)], { type });
  } finally {
    await reader.cancel().catch(() => undefined);
    reader.releaseLock();
  }
}
