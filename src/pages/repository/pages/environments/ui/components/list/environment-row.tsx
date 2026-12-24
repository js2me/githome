import type { ProjectEnvironment } from '@/shared/api/gitlab/endpoints/environments/types';
import { t } from '@/shared/lib/i18n';
import { derived } from '@/shared/lib/solid/dom';
import { Link } from '@/shared/ui/route-link/ui';
import type {
  EnvironmentOperation,
  EnvironmentsPageVM,
} from '../../../model/list/environments-page';
import { DeploymentPreview } from './deployment-preview';
import { EnvironmentActions } from './environment-actions';
import { environmentLink } from './style';
export const EnvironmentRow = (_props: {
  item: ProjectEnvironment;
  model: EnvironmentsPageVM;
  open: (operation: EnvironmentOperation) => void;
}) => {
  const model = _props.model;
  const tier = derived(
    () =>
      _props.item.last_deployment?.tier_in_yaml ??
      (_props.item.tier === 'other' ? undefined : _props.item.tier),
  );
  const deployments = derived(() => [
    ...new Map(
      [_props.item.upcoming_deployment, _props.item.last_deployment].flatMap(
        (deployment) =>
          deployment ? [[deployment.id, deployment] as const] : [],
      ),
    ).values(),
  ]);
  const label = derived(() =>
    model.folder
      ? _props.item.name_without_type ||
        _props.item.name.slice(model.folder.length + 1)
      : _props.item.name,
  );
  return (
    <tr>
      <td>
        <div class="flex flex-wrap items-center gap-2 [overflow-wrap:anywhere]">
          <Link
            className={environmentLink}
            href={model.environmentHref(_props.item.id)}
            title={_props.item.name}
          >
            {label.value}
          </Link>
          {tier.value && <code class="environments-badge">{tier.value}</code>}
        </div>
      </td>
      <td>
        {deployments.value.length ? (
          <ol class="environments-timeline list-none">
            {deployments.value.map((deployment) => (
              <DeploymentPreview
                item={deployment}
                environmentId={_props.item.id}
                model={model}
              />
            ))}
          </ol>
        ) : (
          <span class="text-fg-muted text-sm">{t('environments.empty')}</span>
        )}
      </td>
      <td>
        <EnvironmentActions
          item={_props.item}
          model={model}
          open={_props.open}
        />
      </td>
    </tr>
  );
};
