import { isFullCommitSha } from '@/shared/lib/gitlab/commit-sha';
import { LocalizedError } from '@/shared/lib/i18n/localized-error';
import type { RemoteRepository } from '../remote/repository';
import { snapshotPointer } from '../remote/safety/lfs';
import { contentOid } from '../remote/safety/lfs-update';

// Some reverse proxies hide X-Gitlab-Commit-Id. Check the file itself before
// pinning a mutable ref so a link never points at a newer copy of the text.
export async function resolveFileCommit(
  api: RemoteRepository,
  path: string,
  ref: string,
  content: string | null,
  image: Blob | null,
) {
  const snapshot = await api.snapshot(path, ref);
  const commit = snapshot.commit_id;
  const failed = new LocalizedError('files.copyFailed');
  if (!commit || !isFullCommitSha(commit)) throw failed;
  const pointer = image && snapshotPointer(snapshot);
  if (image && pointer) {
    if (
      image.size === pointer.size &&
      (await contentOid(await image.arrayBuffer())) === pointer.oid
    )
      return commit;
    throw failed;
  }
  const bytes = Uint8Array.from(atob(snapshot.content), (value) =>
    value.charCodeAt(0),
  );
  if (image) {
    if (image.size !== bytes.length) throw failed;
    const displayed = new Uint8Array(await image.arrayBuffer());
    if (displayed.every((byte, index) => byte === bytes[index])) return commit;
  } else if (
    content !== null &&
    new TextDecoder('utf-8', { fatal: true }).decode(bytes) === content
  ) {
    return commit;
  }
  throw failed;
}
