import type { RemoteMode } from '../../../model/remote/operations';
import { Blame } from './blame/blame';
import { BranchForm } from './branches/branch-form';
import { Branches } from './branches/branches';
import { BranchDetails } from './branches/details';
import { QueuePreview } from './commit/commit-queue';
import { FileForm } from './commit/file-form';
import { StagedEditor } from './commit/staged-editor';
import { Compare } from './comparison/compare';
import { ArchiveForm } from './folders/archive-form';
import { History } from './history';
import { LockPanel } from './locks/lock-panel';

export const DialogContent = (props: { mode: RemoteMode }) => {
  const { mode } = props;
  switch (mode) {
    case 'locks':
      return <LockPanel />;
    case 'branches':
      return <Branches />;
    case 'branchDetails':
      return <BranchDetails />;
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
      return <History />;
    case 'blame':
      return <Blame />;
    case 'archive':
      return <ArchiveForm />;
    case 'download':
      return null;
    default:
      return <FileForm mode={mode} />;
  }
};
