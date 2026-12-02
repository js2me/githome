import { observer } from 'mobx-react-lite';
import type { ReactNode } from 'react';
import { t } from '@/shared/lib/i18n';
import { ReviewChangesPane } from '@/shared/ui/review-workspace/changes-pane';
import { ReviewFilesSidebar } from '@/shared/ui/review-workspace/files-sidebar';
import { ReviewWorkspaceFrame } from '@/shared/ui/review-workspace/frame';
import type { MrFilesPane } from '@/shared/ui/review-workspace/model/files-pane';
import type { MobileFilesPane } from '@/shared/ui/review-workspace/model/mobile-files-pane';
import {
  type ReviewPanel,
  ReviewSegments,
} from '@/shared/ui/review-workspace/segments';
import { CodeReview, type CodeReviewProps } from '@/widgets/code-review';
import { RequestDescription } from './description/request-description';

interface RequestReviewProps {
  diff: Omit<
    CodeReviewProps,
    'layout' | 'treeNaturalWidthLimit' | 'onTreeWidthChange'
  >;
  filesPane: MrFilesPane;
  mobileFiles: MobileFilesPane;
  onAttach: (node: HTMLDivElement | null) => void;
  count: number;
  loading: boolean;
  filters: ReactNode;
  header: ReactNode;
  panel: ReviewPanel;
  onSelectPanel: (panel: ReviewPanel) => void;
  discussionCount?: number | null;
  hasUnreadDiscussion?: boolean;
  commitCount: number | null;
  description?: ReactNode;
  discussion: ReactNode;
  commits: ReactNode;
  review: ReactNode;
  context: ReactNode;
}

export const RequestReview = observer(
  ({
    diff,
    filesPane,
    mobileFiles,
    onAttach,
    count,
    loading,
    filters,
    header,
    panel,
    onSelectPanel,
    discussionCount = null,
    hasUnreadDiscussion = false,
    commitCount,
    description,
    discussion,
    commits,
    review,
    context,
  }: RequestReviewProps) => (
    <CodeReview
      {...diff}
      treeNaturalWidthLimit={filesPane.autoTreeWidthLimit}
      onTreeWidthChange={
        filesPane.manualWidth ? undefined : filesPane.setNaturalWidth
      }
      layout={({ tree, content }) => (
        <ReviewWorkspaceFrame
          mobileFiles={mobileFiles}
          onAttach={onAttach}
          sidebar={
            <ReviewFilesSidebar
              mobileFiles={mobileFiles}
              filesPane={filesPane}
              count={count}
              tree={tree}
              filters={filters}
            />
          }
          header={header}
          panels={
            <ReviewSegments
              panels={[
                {
                  id: 'description',
                  label: t('review.description'),
                  count: null,
                },
                {
                  id: 'discussion',
                  label: t('workbench.discussion'),
                  count: discussionCount,
                  unread: hasUnreadDiscussion,
                },
                {
                  id: 'commits',
                  label: t('workbench.commits'),
                  count: commitCount,
                },
              ]}
              current={panel}
              onSelect={onSelectPanel}
            />
          }
          overview={
            panel === 'discussion' ? (
              discussion
            ) : panel === 'commits' ? (
              commits
            ) : description ? (
              <RequestDescription>{description}</RequestDescription>
            ) : (
              <p className="mr-pane-message">{t('workbench.noDescription')}</p>
            )
          }
          review={review}
          context={context}
          changes={
            <ReviewChangesPane
              count={count}
              loading={loading}
              content={content}
            />
          }
        />
      )}
    />
  ),
);
