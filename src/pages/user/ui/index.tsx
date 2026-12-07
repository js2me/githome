import { withViewModel } from 'mobx-view-model-react';
import { GitlabUserProfile } from '@/shared/ui/gitlab-user-profile/ui';
import { UserPageVM } from '../model/vm';

export const UserPage = withViewModel(UserPageVM, ({ model }) => (
  <GitlabUserProfile connection={model.connection} target={model.target} />
));
