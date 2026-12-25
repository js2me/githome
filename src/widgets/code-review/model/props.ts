import type { JSX } from 'solid-js';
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
  tree: JSX.Element;
  content: JSX.Element;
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
  treeHeaderAction?: JSX.Element;
  treeFooter?: JSX.Element;
  status?: JSX.Element;
  footer?: JSX.Element;
  inlineSearchOnTouch?: boolean;
  fileReview?: FileReview;
  layout?: (regions: Regions) => JSX.Element;
}
