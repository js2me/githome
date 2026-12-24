import { createMemo } from 'solid-js';
import type { ProjectEnvironment } from '@/shared/api/gitlab/endpoints/environments/types';
import { t } from '@/shared/lib/i18n';
import { Link } from '@/shared/ui/route-link/ui';
import type {
  EnvironmentOperation,
  EnvironmentsPageVM,
} from '../../../model/list/environments-page';
import { DeploymentPreview } from './deployment-preview';
import { EnvironmentActions } from './environment-actions';
import { environmentLink } from './style';
export const EnvironmentRow = (props: {
  item: ProjectEnvironment;
  model: EnvironmentsPageVM;
  open: (operation: EnvironmentOperation) => void;
}) => {
  const model = props.model;
  const tier = () =>
    props.item.last_deployment?.tier_in_yaml ??
    (props.item.tier === 'other' ? undefined : props.item.tier);
  const deployments = createMemo(() => [
    ...new Map(
      [props.item.upcoming_deployment, props.item.last_deployment].flatMap(
        (deployment) =>
          deployment ? [[deployment.id, deployment] as const] : [],
      ),
    ).values(),
  ]);
  const label = createMemo(() =>
    model.folder
      ? props.item.name_without_type ||
        props.item.name.slice(model.folder.length + 1)
      : props.item.name,
  );
  return (
    <tr>
      <td>
        <div class="flex flex-wrap items-center gap-2 [overflow-wrap:anywhere]">
          <Link
            className={environmentLink}
            href={model.environmentHref(props.item.id)}
            title={props.item.name}
          >
            {label()}
          </Link>
          {tier() && <code class="environments-badge">{tier()}</code>}
        </div>
      </td>
      <td>
        {deployments().length ? (
          <ol class="environments-timeline list-none">
            {deployments().map((deployment) => (
              <DeploymentPreview
                item={deployment}
                environmentId={props.item.id}
                model={model}
              />
            ))}
          </ol>
        ) : (
          <span class="text-fg-muted text-sm">{t('environments.empty')}</span>
        )}
      </td>
      <td>
        <EnvironmentActions item={props.item} model={model} open={props.open} />
      </td>
    </tr>
  );
};
