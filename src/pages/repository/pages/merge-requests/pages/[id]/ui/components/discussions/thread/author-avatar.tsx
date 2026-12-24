import type { GitLabNoteDC } from '@/shared/api/gitlab';
import { t } from '@/shared/lib/i18n';
import { GitlabAvatar } from '@/shared/ui/gitlab-avatar/ui';
export const AuthorAvatar = (props: { note: GitLabNoteDC }) => {
  const authorName = () => props.note.author?.name ?? t('review.unknown');
  return (
    <GitlabAvatar
      className="h-8 w-8 shrink-0 rounded-full object-cover"
      avatarUrl={props.note.author?.avatar_url}
      name={authorName()}
    />
  );
};
