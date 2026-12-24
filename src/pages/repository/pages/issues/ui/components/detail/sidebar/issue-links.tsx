import { withPropsViewModel } from 'mobx-view-model-solid';
import {
  addIssueLink,
  removeIssueLink,
} from '@/shared/api/gitlab/endpoints/issues/activity';
import type { IssueLinkType } from '@/shared/api/gitlab/endpoints/issues/contracts';
import { t } from '@/shared/lib/i18n';
import { derived } from '@/shared/lib/solid/dom';
import { IssueLinksVM } from '../../../../model/detail/sidebar/issue-links';
import { IssueError } from '../../issue-error';

const linkTypes: IssueLinkType[] = ['relates_to', 'blocks', 'is_blocked_by'];
export const IssueLinks = withPropsViewModel(IssueLinksVM, (_props) => {
  const model = _props.model;
  const match = derived(() =>
    /^(\d+|[\w.-]+(?:\/[\w.-]+)+)?#([1-9]\d*)$/.exec(model.reference.trim()),
  );
  const iid = derived(() => Number(match.value?.[2]));
  return (
    <section class="glass-panel issue-card space-y-2">
      <div class="flex items-center justify-between gap-2">
        <h2 class="font-semibold text-sm">{t('issues.links')}</h2>
        {!model.adding && (
          <button
            class="glass-control issue-button"
            type="button"
            onClick={() => model.setAdding(true)}
          >
            {t('issues.addLink')}
          </button>
        )}
      </div>
      {model.adding && (
        <form
          class="space-y-2"
          onSubmit={(event) => {
            event.preventDefault();
            if (!match.value || !Number.isSafeInteger(iid.value)) return;
            void model.action.run(
              () =>
                addIssueLink(
                  _props.scope.connection,
                  _props.target,
                  match.value![1] ?? String(_props.scope.projectId),
                  iid.value,
                  model.type,
                ),
              () => {
                model.setReference('');
                model.setAdding(false);
                model.links.reload();
              },
            );
          }}
        >
          <label class="issue-field">
            {t('issues.reference')}
            <input
              class="glass-input issue-input"
              required
              placeholder="group/project#123"
              value={model.reference}
              onInput={(event) => model.setReference(event.target.value)}
            />
          </label>
          <label class="issue-field">
            {t('issues.linkType')}
            <select
              class="glass-input issue-input"
              value={model.type}
              onChange={(event) =>
                model.setType(event.target.value as IssueLinkType)
              }
            >
              {linkTypes.map((value) => (
                <option value={value}>{t(`issues.link.${value}`)}</option>
              ))}
            </select>
          </label>
          <div class="flex gap-2">
            <button
              class="glass-control issue-button"
              type="submit"
              disabled={
                model.action.pending ||
                !match.value ||
                !Number.isSafeInteger(iid.value)
              }
            >
              {t('common.save')}
            </button>
            <button
              class="glass-control issue-button"
              type="button"
              disabled={model.action.pending}
              onClick={() => model.setAdding(false)}
            >
              {t('common.cancel')}
            </button>
          </div>
        </form>
      )}
      <IssueError error={model.links.error} retry={model.links.reload} />
      <IssueError error={model.action.error} />
      {model.links.loading && !model.links.data && (
        <p class="text-fg-muted text-sm">{t('common.loading')}</p>
      )}
      {model.links.data?.length === 0 && (
        <p class="text-fg-muted text-sm">{t('issues.none')}</p>
      )}
      <ul class="space-y-2">
        {model.links.data?.map((link) => (
          <li class="flex items-start gap-2 text-sm">
            <div class="min-w-0 flex-1">
              <p class="text-fg-muted text-xs">
                {t(`issues.link.${link.link_type}`)}
              </p>
              <button
                class="break-words text-left text-brand hover:underline"
                type="button"
                onClick={() =>
                  _props.scope.workspace.navigation.issues.open(
                    link.project_id,
                    link.iid,
                    link.title,
                  )
                }
              >
                #{link.iid} {link.title}
              </button>
            </div>
            <button
              type="button"
              class="glass-control issue-button px-2"
              aria-label={t('issues.removeLink', {
                iid: link.iid,
              })}
              disabled={model.action.pending}
              onClick={() => {
                void model.action.run(
                  () =>
                    removeIssueLink(
                      _props.scope.connection,
                      _props.target,
                      link.issue_link_id,
                    ),
                  model.links.reload,
                );
              }}
            >
              ×
            </button>
          </li>
        ))}
      </ul>
    </section>
  );
});
