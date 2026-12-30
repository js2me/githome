import { LocalizedError } from '@/shared/lib/i18n/localized-error';
import { gitlabGraphql } from '../../../client';
import { changed, type Label, type LabelScope } from './contracts';

// The REST list does not expose GitLab's irreversible lock-on-merge flag.
export async function ensureUnlocked(
  scope: LabelScope,
  actor: string,
  item: Label,
  signal: AbortSignal,
) {
  const group = scope.kind === 'groups';
  const data = await gitlabGraphql<{
    currentUser?: { id: string };
    subject?: {
      id: string;
      fullPath: string;
      labels?: {
        nodes?: { id: string; title: string; lockOnMerge?: boolean }[];
      };
    };
  }>(
    scope.connection,
    `query LabelLock($path:ID!, $title:String!, $archived:Boolean!){
 currentUser{id}
 subject:${group ? 'group' : 'project'}(fullPath:$path) {
 id fullPath
 labels(title:$title,archived:$archived,includeAncestorGroups:false${group ? ', includeDescendantGroups:false, onlyGroupLabels:true' : ''}, first:2) {nodes{id title lockOnMerge}}
 }
 }`,
    { path: scope.fullPath, title: item.name, archived: item.archived },
    signal,
  );
  const labels = data?.subject?.labels?.nodes;
  const kind = group ? 'Group' : 'Project';
  if (
    data?.currentUser?.id !== actor ||
    data?.subject?.id !== `gid://gitlab/${kind}/${scope.id}` ||
    data.subject.fullPath !== scope.fullPath ||
    labels?.length !== 1 ||
    labels[0]?.title !== item.name ||
    !['Label', `${kind}Label`].some(
      (type) => labels[0].id === `gid://gitlab/${type}/${item.id}`,
    )
  )
    throw changed();
  if (labels[0].lockOnMerge !== false)
    throw new LocalizedError('resourceLabels.locked');
}
