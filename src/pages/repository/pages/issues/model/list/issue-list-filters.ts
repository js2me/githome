import { actionBound, observableRef } from '@xmob/core';
import type { IssueFilters } from '@/shared/api/gitlab/endpoints/issues/contracts';
import { IssueViewModel } from '../issue-view-model';

interface Props {
  filters: IssueFilters;
  onChange: (filters: IssueFilters) => void;
  onCreate?: () => void;
}

export class IssueListFiltersVM extends IssueViewModel<Props> {
  @observableRef accessor draft = this.payload.filters;
  @observableRef accessor expanded = false;

  @actionBound toggleExpanded() {
    this.expanded = !this.expanded;
  }

  @actionBound setDraft(draft: IssueFilters) {
    this.draft = draft;
  }
}
