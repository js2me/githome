import { actionBound, observable } from '@xmob/core';
import type {
  IssueTarget,
  IssueTimeStats,
} from '@/shared/api/gitlab/endpoints/issues/contracts';
import type { IssueScope } from '../../issue-scope';
import { IssueViewModel } from '../../issue-view-model';

interface Props {
  scope: IssueScope;
  target: IssueTarget;
  stats: IssueTimeStats;
  canEdit: boolean;
  reload: () => void;
}

export class IssueTimeTrackingVM extends IssueViewModel<Props> {
  @observable accessor duration = '';
  @observable accessor type: 'time_estimate' | 'add_spent_time' =
    'time_estimate';
  readonly action = this.createAction();
  @actionBound setDuration(duration: string) {
    this.duration = duration;
  }
  @actionBound setType(type: 'time_estimate' | 'add_spent_time') {
    this.type = type;
  }
}
