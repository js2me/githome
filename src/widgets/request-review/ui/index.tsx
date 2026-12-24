import { children, type JSX, mergeProps } from 'solid-js';
import { t } from '@/shared/lib/i18n';
import { AiAgentIcon } from '@/shared/ui/ai-agent-icon/ui';
import type { MrFilesPane } from '@/shared/ui/review-workspace/model/files-pane';
import type { MobileFilesPane } from '@/shared/ui/review-workspace/model/mobile-files-pane';
import { ReviewWorkspaceFrame } from '@/shared/ui/review-workspace/ui';
import { ReviewChangesPane } from '@/shared/ui/review-workspace/ui/components/changes-pane';
import { ReviewFilesSidebar } from '@/shared/ui/review-workspace/ui/components/files-sidebar';
import {
  type ReviewPanel,
  ReviewSegments,
} from '@/shared/ui/review-workspace/ui/components/segments';
import { Link } from '@/shared/ui/route-link/ui';
import type { CodeReviewProps } from '@/widgets/code-review/model/props';
import { CodeReview } from '@/widgets/code-review/ui';
import { RequestDescription } from './components/description/request-description';

const codeControlClass =
  'glass-control shrink-0 rounded-md px-2 py-0.5 text-xs';
interface RequestReviewProps {
  diff: Omit<
    CodeReviewProps,
    | 'layout'
    | 'treeHeaderAction'
    | 'treeNaturalWidthLimit'
    | 'onTreeWidthChange'
  >;
  filesPane: MrFilesPane;
  mobileFiles: MobileFilesPane;
  onAttach: (node: HTMLDivElement | null) => void;
  count: number | null;
  codeHref?: string;
  loading: boolean;
  filters: JSX.Element;
  header: JSX.Element;
  panel: ReviewPanel;
  onSelectPanel: (panel: ReviewPanel) => void;
  discussionCount?: number | null;
  hasUnreadDiscussion?: boolean;
  commitCount: number | null;
  description?: JSX.Element;
  discussion: JSX.Element;
  commits: JSX.Element;
  chat?: JSX.Element;
  chatBusy?: boolean;
  review: JSX.Element;
  context: JSX.Element;
}
export const RequestReview = (_props: RequestReviewProps) => {
  const _values = mergeProps(
    {
      discussionCount: null,
      hasUnreadDiscussion: false,
    },
    _props,
  );
  const chat = children(() => _values.chat);
  return (
    <CodeReview
      {..._values.diff}
      treeHeaderAction={
        _values.codeHref ? (
          <Link href={_values.codeHref} className={codeControlClass}>
            {t('common.code')}
          </Link>
        ) : (
          <button
            type="button"
            class={`${codeControlClass} opacity-50`}
            disabled
          >
            {t('common.code')}
          </button>
        )
      }
      treeNaturalWidthLimit={_values.filesPane.autoTreeWidthLimit}
      onTreeWidthChange={
        _values.filesPane.manualWidth
          ? undefined
          : _values.filesPane.setNaturalWidth
      }
      layout={({ tree, content }) => (
        <ReviewWorkspaceFrame
          mobileFiles={_values.mobileFiles}
          onAttach={_values.onAttach}
          sidebar={
            <ReviewFilesSidebar
              mobileFiles={_values.mobileFiles}
              filesPane={_values.filesPane}
              count={_values.count}
              tree={tree}
              filters={_values.filters}
            />
          }
          header={_values.header}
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
                  count: _values.discussionCount,
                  unread: _values.hasUnreadDiscussion,
                },
                {
                  id: 'commits',
                  label: t('workbench.commits'),
                  count: _values.commitCount,
                },
                ...(chat()
                  ? [
                      {
                        id: 'chat' as const,
                        label: t('ai.chat'),
                        count: null,
                        icon: (
                          <AiAgentIcon
                            className="size-3.5 shrink-0 text-accent-blue"
                            active={_values.chatBusy}
                          />
                        ),
                      },
                    ]
                  : []),
              ]}
              current={_values.panel}
              onSelect={_values.onSelectPanel}
            />
          }
          overview={
            <>
              {_values.panel === 'discussion' ? (
                _values.discussion
              ) : _values.panel === 'commits' ? (
                _values.commits
              ) : _values.panel === 'chat' &&
                chat() ? null : _values.description ? (
                <RequestDescription>{_values.description}</RequestDescription>
              ) : (
                <p class="mr-pane-message">{t('workbench.noDescription')}</p>
              )}
              {chat() && <div hidden={_values.panel !== 'chat'}>{chat()}</div>}
            </>
          }
          review={_values.review}
          context={_values.context}
          changes={
            <ReviewChangesPane
              count={_values.count}
              loading={_values.loading}
              content={content}
            />
          }
        />
      )}
    />
  );
};
