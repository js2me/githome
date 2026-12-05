import type { ViewModelParams } from 'mobx-view-model';
import { VM } from '@/shared/lib/view-models/vm';
import type { Globals } from '@/shared/model/globals';
import { commitSubject, createPipelineCommitQuery } from './commit';

export interface PipelineRunItem {
  key: string;
  id: number;
  name: string;
  status: string;
  href?: string;
  sha?: string;
  commitFilesHref?: string;
  projectId?: number;
  commitMessage?: string | null;
  open: () => void;
}

interface Props {
  item: PipelineRunItem;
  selected: boolean;
}

export class PipelineHistoryRunVM extends VM<Props> {
  private readonly commit;

  constructor(globals: Globals, params: ViewModelParams<Props>) {
    super(globals, params);
    this.commit = createPipelineCommitQuery({
      globals,
      abortSignal: this.unmountSignal,
      params: () => {
        const { projectId, sha, commitMessage } = this.payload.item;
        return projectId != null && sha && !commitMessage
          ? { projectId, sha }
          : null;
      },
    });
  }

  get message() {
    return (
      this.payload.item.commitMessage ||
      this.commit.data?.message ||
      this.commit.data?.title
    );
  }

  get subject() {
    return commitSubject(this.message);
  }
}
