import { sameProject } from '@/entities/notifications/model/subscription';
import type { Workspace } from '@/features/workspace-navigation/model/workspace';
import { accountQuery } from '@/shared/lib/navigation/account-location';
import { isNotificationTarget } from '@/shared/lib/notifications/contracts';

import { LayoutVM } from '@/widgets/layout/model/vm';

export function openNotification(workspace: Workspace, target: unknown) {
  if (!isNotificationTarget(target)) return;
  const { stores, navigation, routes } = workspace;
  const { connectionId, projectId, iid, pipelineId, jobId } = target;
  const connection = stores.settings.connections.find((item) =>
    sameProject(target, item, projectId),
  );
  const project =
    connection &&
    stores.notifications.projects.find((item) =>
      sameProject(item, connection, projectId),
    );
  if (!project || !stores.notifications.enabled) return;
  stores.viewModels.get(LayoutVM)?.appSettings.close();
  navigation.mergeRequests.rememberReviewPosition();
  if (iid) {
    navigation.mergeRequests.open(
      connectionId,
      { id: projectId, path_with_namespace: project.path },
      iid,
      `!${iid}`,
    );
  } else {
    void routes.pipelines.open(
      { projectId: String(projectId) },
      {
        mergeQuery: false,
        query: {
          ...accountQuery(connectionId),
          pipeline: String(pipelineId),
          job: jobId && String(jobId),
        },
      },
    );
  }
}
