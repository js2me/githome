import type { ReactNode } from 'react';
import type { ActiveDiffFile } from '@/shared/lib/diff/navigation/active-diff-file';
import type { ReviewFileTreeState } from '@/shared/lib/diff/review-session/tree';
import type { GitDiffProps } from '@/shared/ui/git-diff/model/vm';
import type { ReviewedFiles } from '@/shared/ui/review-file-button/model/vm';
import type { AutoReviewMode } from './auto-review-mode';

type ReviewData = Pick<GitDiffProps, 'changes' | 'discussions'>;
export type CodeReviewDiff = Omit<
  GitDiffProps,
  | 'activeFile'
  | 'onActiveFileChange'
  | 'fileReview'
  | 'autoReviewEnabled'
  | 'discussionIndex'
  | 'hiddenFileKeys'
>;

interface FileReview {
  store: ReviewedFiles;
  head: string;
  base: string | null;
  autoReview?: AutoReviewMode;
}

interface Regions {
  tree: ReactNode;
  content: ReactNode;
}

export interface CodeReviewProps {
  revision?: string;
  diff?: CodeReviewDiff;
  treeData?: ReviewData;
  navigation?: ActiveDiffFile;
  onSelectFile?: (fileKey: string, jump: (key: string) => void) => void;
  treeNaturalWidthLimit?: number;
  onTreeWidthChange?: (width: number) => void;
  fileTreeState?: ReviewFileTreeState;
  treeHeaderAction?: ReactNode;
  treeFooter?: ReactNode;
  status?: ReactNode;
  footer?: ReactNode;
  inlineSearchOnTouch?: boolean;
  fileReview?: FileReview;
  layout?: (regions: Regions) => ReactNode;
}
