import { observer } from 'mobx-react-lite';
import { Link } from 'mobx-route/react';
import type { ProjectEnvironment } from '@/shared/api/gitlab/endpoints/environments/types';
import { t } from '@/shared/lib/i18n';
import type {
  EnvironmentOperation,
  EnvironmentsPageVM,
} from '../../../model/list/environments-page';
import { DeploymentPreview } from './deployment-preview';
import { EnvironmentActions } from './environment-actions';
import { environmentLink } from './style';

export const EnvironmentRow = observer(
  ({
    item,
    model,
    open,
  }: {
    item: ProjectEnvironment;
    model: EnvironmentsPageVM;
    open: (operation: EnvironmentOperation) => void;
  }) => {
    const tier =
      item.last_deployment?.tier_in_yaml ??
      (item.tier === 'other' ? undefined : item.tier);
    const deployments = [
      ...new Map(
        [item.upcoming_deployment, item.last_deployment].flatMap(
          (deployment) =>
            deployment ? [[deployment.id, deployment] as const] : [],
        ),
      ).values(),
    ];
    const label = model.folder
      ? item.name_without_type || item.name.slice(model.folder.length + 1)
      : item.name;

    return (
      <tr>
        <td>
          <div className="flex flex-wrap items-center gap-2 [overflow-wrap:anywhere]">
            <Link
              className={environmentLink}
              href={model.environmentHref(item.id)}
              title={item.name}
            >
              {label}
            </Link>
            {tier && <code className="environments-badge">{tier}</code>}
          </div>
        </td>
        <td>
          {deployments.length ? (
            <ol className="environments-timeline list-none">
              {deployments.map((deployment) => (
                <DeploymentPreview
                  key={deployment.id}
                  item={deployment}
                  environmentId={item.id}
                  model={model}
                />
              ))}
            </ol>
          ) : (
            <span className="text-fg-muted text-sm">
              {t('environments.empty')}
            </span>
          )}
        </td>
        <td>
          <EnvironmentActions item={item} model={model} open={open} />
        </td>
      </tr>
    );
  },
);
