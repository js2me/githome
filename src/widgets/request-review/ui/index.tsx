import { children, type JSX } from 'solid-js';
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
export const RequestReview = (props: RequestReviewProps) => {
  const chat = children(() => props.chat);
  return (
    <CodeReview
      {...props.diff}
      treeHeaderAction={
        props.codeHref ? (
          <Link href={props.codeHref} className={codeControlClass}>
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
      treeNaturalWidthLimit={props.filesPane.autoTreeWidthLimit}
      onTreeWidthChange={
        props.filesPane.manualWidth
          ? undefined
          : props.filesPane.setNaturalWidth
      }
      layout={({ tree, content }) => (
        <ReviewWorkspaceFrame
          mobileFiles={props.mobileFiles}
          onAttach={props.onAttach}
          sidebar={
            <ReviewFilesSidebar
              mobileFiles={props.mobileFiles}
              filesPane={props.filesPane}
              count={props.count}
              tree={tree}
              filters={props.filters}
            />
          }
          header={props.header}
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
                  count: props.discussionCount ?? null,
                  unread: props.hasUnreadDiscussion,
                },
                {
                  id: 'commits',
                  label: t('workbench.commits'),
                  count: props.commitCount,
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
                            active={props.chatBusy}
                          />
                        ),
                      },
                    ]
                  : []),
              ]}
              current={props.panel}
              onSelect={props.onSelectPanel}
            />
          }
          overview={
            <>
              {props.panel === 'discussion' ? (
                props.discussion
              ) : props.panel === 'commits' ? (
                props.commits
              ) : props.panel === 'chat' &&
                chat() ? null : props.description ? (
                <RequestDescription>{props.description}</RequestDescription>
              ) : (
                <p class="mr-pane-message">{t('workbench.noDescription')}</p>
              )}
              {chat() && <div hidden={props.panel !== 'chat'}>{chat()}</div>}
            </>
          }
          review={props.review}
          context={props.context}
          changes={
            <ReviewChangesPane
              count={props.count}
              loading={props.loading}
              content={content}
            />
          }
        />
      )}
    />
  );
};
