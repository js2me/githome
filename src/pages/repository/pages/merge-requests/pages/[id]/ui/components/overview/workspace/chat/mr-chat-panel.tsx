import { observer } from 'mobx-react-lite';
import { updateMergeRequestDetailCache } from '@/shared/api/gitlab/queries/merge-requests/cache';
import { loadLatestGitlabAiReview } from '@/shared/lib/ai/latest/gitlab';
import { codexEnabledKey } from '@/shared/lib/ai/preferences';
import { createAiReviewContext } from '@/shared/lib/ai/review-context';
import { t } from '@/shared/lib/i18n';
import { aiReviewScope } from '@/shared/ui/git-diff/ai/model/context';
import type { MergeRequestDetailVM } from '../../../../../model/merge-request-detail';
import { MrCodexChat } from './mr-codex-chat';

export const MrChatPanel = observer(
  ({ model }: { model: MergeRequestDetailVM }) => {
    const api = window.githomeAi;
    if (!api || !codexEnabledKey.value)
      return (
        <p className="mr-pane-message">
          {t(api ? 'ai.chatEnableCodex' : 'ai.chatDesktopOnly')}
        </p>
      );

    const { project, mrInfo } = model.parentViewModel;
    const mr = mrInfo.mergeRequestDetail;
    const { connection } = model.markdownScope;
    const context =
      project &&
      mr &&
      createAiReviewContext({
        connection,
        repository: project.path_with_namespace,
        projectId: project.id,
        number: mr.iid,
        revision: mr.diff_refs?.head_sha ?? mr.sha,
        baseRevision: mr.diff_refs?.base_sha || mr.diff_refs?.start_sha,
        reviewUrl: mr.web_url,
        title: mr.title,
        description: mr.description,
      });
    if (!context || !connection || !project || !mr)
      return (
        <p className="mr-pane-message">
          {t('review.fileVersionIsUnavailable')}
        </p>
      );

    return (
      <MrCodexChat
        key={aiReviewScope(context)}
        api={api}
        active={model.overviewPanel === 'chat'}
        onBusyChange={model.setChatBusy}
        onPushed={() =>
          updateMergeRequestDetailCache(
            connection,
            project.id,
            mr.iid,
            {},
            true,
          )
        }
        context={context}
        loadLatest={(signal) =>
          loadLatestGitlabAiReview(connection, project, mr.iid, signal)
        }
      />
    );
  },
);
