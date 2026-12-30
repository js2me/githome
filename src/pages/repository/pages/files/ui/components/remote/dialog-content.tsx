import type { RemoteMode } from '../../../model/remote/operations';
import { BranchForm } from './branches/branch-form';
import { Branches } from './branches/branches';
import { QueuePreview } from './commit/commit-queue';
import { FileForm } from './commit/file-form';
import { StagedEditor } from './commit/staged-editor';
import { Compare } from './compare';
import { History } from './history';
import { LockPanel } from './locks/lock-panel';

export const DialogContent = (props: { mode: RemoteMode }) => {
  const { mode } = props;
  switch (mode) {
    case 'locks':
      return <LockPanel />;
    case 'branches':
      return <Branches />;
    case 'queue':
      return <QueuePreview />;
    case 'editStaged':
      return <StagedEditor />;
    case 'protect':
    case 'unprotect':
    case 'newBranch':
    case 'removeBranch':
    case 'removeMerged':
      return <BranchForm mode={mode} />;
    case 'compare':
      return <Compare />;
    case 'history':
    case 'blame':
      return <History />;
    case 'download':
    case 'archive':
      return null;
    default:
      return <FileForm mode={mode} />;
  }
};
