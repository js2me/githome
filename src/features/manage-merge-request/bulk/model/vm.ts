import { actionBound, computed, observableRef } from '@xmob/core';
import type { GitLabMergeRequestDC } from '@/shared/api/gitlab/data-contracts';
import type { BulkScope } from '@/shared/api/gitlab/endpoints/merge-requests/bulk/edit';
import {
  invalidateMergeRequestLists,
  patchMergeRequestDetail,
} from '@/shared/api/gitlab/queries/merge-requests/cache';
import { VM } from '@/shared/lib/view-models/vm';
import type { Choice } from '../../model/picker';
import {
  type Assignment,
  type BulkDraft,
  emptyDraft,
  type Values,
  validDraft,
} from './plan';
import { BulkQueue, BulkRow } from './queue';

interface Props extends BulkScope {
  selected: GitLabMergeRequestDC[];
  visibleIds: ReadonlySet<number>;
  onRemove: (id: number) => void;
  onClose: (applied: boolean) => void;
}
export class BulkEditorVM extends VM<Props> {
  @observableRef accessor draft: BulkDraft = emptyDraft();
  readonly queue = new BulkQueue(
    () => ({
      project: this.payload.project,
      connection: this.payload.connection,
    }),
    this.unmountSignal,
    ({ connection, project }, iid) =>
      patchMergeRequestDetail(connection, project.id, iid, {}, true),
    ({ connection, project }) =>
      invalidateMergeRequestLists(connection, project.id),
  );
  @computed get canPreview() {
    return !!this.payload.selected.length && validDraft(this.draft);
  }
  @computed get rows() {
    return this.queue.phase === 'edit'
      ? this.payload.selected.map((row) => new BulkRow(row))
      : this.queue.rows;
  }
  @actionBound change(fields: Partial<BulkDraft>) {
    if (this.queue.phase === 'edit') this.draft = { ...this.draft, ...fields };
  }
  @actionBound select(field: Assignment | 'milestone', value: Values) {
    this.change({ [field]: value });
  }
  @actionBound selectLabels(
    field: 'addLabels' | 'removeLabels',
    items: Choice[],
  ) {
    const other = field === 'addLabels' ? 'removeLabels' : 'addLabels';
    this.change({
      [field]: items,
      [other]: this.draft[other].filter(
        (old) => !items.some((item) => old.id === item.id),
      ),
    });
  }
  @actionBound preview() {
    if (this.canPreview)
      void this.queue.preview(this.payload.selected, this.draft);
  }
  @actionBound close() {
    if (this.queue.busy) this.queue.stop();
    else this.payload.onClose(this.queue.phase === 'results');
  }
}
