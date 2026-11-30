import { actionBound, observableRef } from 'mobx';
import type { IssueFilters } from '@/shared/api/gitlab/endpoints/issues/contracts';
import { IssueViewModel } from '../issue-view-model';

interface Props {
  filters: IssueFilters;
  onChange: (filters: IssueFilters) => void;
}

export class IssueListFiltersVM extends IssueViewModel<Props> {
  @observableRef accessor draft = this.payload.filters;
  @actionBound setDraft(draft: IssueFilters) {
    this.draft = draft;
  }
}
