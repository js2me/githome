import type { GitLabNoteDC } from '@/shared/api/gitlab';
import { t } from '@/shared/lib/i18n';
import { derived } from '@/shared/lib/solid/dom';
import { GitlabAvatar } from '@/shared/ui/gitlab-avatar/ui';
export const AuthorAvatar = (_props: { note: GitLabNoteDC }) => {
  const authorName = derived(
    () => _props.note.author?.name ?? t('review.unknown'),
  );
  return (
    <GitlabAvatar
      className="h-8 w-8 shrink-0 rounded-full object-cover"
      avatarUrl={_props.note.author?.avatar_url}
      name={authorName.value}
    />
  );
};
