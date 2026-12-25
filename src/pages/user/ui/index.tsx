import { withViewModel } from 'mobx-view-model-solid';
import { GitlabUserProfile } from '@/shared/ui/gitlab-user-profile/ui';
import { UserPageVM } from '../model/vm';
export const UserPage = withViewModel(UserPageVM, ({ model }) => {
  return (
    <GitlabUserProfile connection={model.connection} target={model.target} />
  );
});
