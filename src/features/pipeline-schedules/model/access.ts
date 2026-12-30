import type {
  GitLabProjectDC,
  GitLabUserDC,
} from '@/shared/api/gitlab/data-contracts';
import type { Schedule } from './api';

export function scheduleAccess(
  project: GitLabProjectDC,
  user: Pick<GitLabUserDC, 'id' | 'username'> | undefined,
  item?: Schedule,
) {
  const role = Math.max(
    project.permissions?.project_access?.access_level ?? 0,
    project.permissions?.group_access?.access_level ?? 0,
  );
  const developer = !project.archived && role >= 30;
  const maintainer = developer && role >= 40;
  const owner = item?.owner;
  const own =
    !!user &&
    !!owner &&
    (owner.id != null
      ? user.id === owner.id
      : !!user.username && user.username === owner.username);
  // GitLab checks protected refs and custom permissions on the request.
  // Even a maintainer must take ownership before editing another user's schedule.
  return {
    save: developer && (!item || own),
    play: developer,
    delete: maintainer || (developer && own),
    take_ownership: maintainer && !!user && !own,
  };
}
