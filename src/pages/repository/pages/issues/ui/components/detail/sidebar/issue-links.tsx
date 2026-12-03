import { withPropsViewModel } from 'mobx-view-model-react';
import {
  addIssueLink,
  removeIssueLink,
} from '@/shared/api/gitlab/endpoints/issues/activity';
import type { IssueLinkType } from '@/shared/api/gitlab/endpoints/issues/contracts';
import { t } from '@/shared/lib/i18n';
import { IssueLinksVM } from '../../../../model/detail/sidebar/issue-links';
import { IssueError } from '../../issue-error';

const linkTypes: IssueLinkType[] = ['relates_to', 'blocks', 'is_blocked_by'];

export const IssueLinks = withPropsViewModel(
  IssueLinksVM,
  ({ model, scope, target }) => {
    const {
      links,
      adding,
      reference,
      type,
      action,
      setAdding,
      setReference,
      setType,
    } = model;
    const { connection, projectId, workspace } = scope;
    const match = /^(\d+|[\w.-]+(?:\/[\w.-]+)+)?#([1-9]\d*)$/.exec(
      reference.trim(),
    );
    const iid = Number(match?.[2]);
    return (
      <section className="glass-panel issue-card space-y-2">
        <div className="flex items-center justify-between gap-2">
          <h2 className="font-semibold text-sm">{t('issues.links')}</h2>
          {!adding && (
            <button
              className="glass-control issue-button"
              type="button"
              onClick={() => setAdding(true)}
            >
              {t('issues.addLink')}
            </button>
          )}
        </div>
        {adding && (
          <form
            className="space-y-2"
            onSubmit={(event) => {
              event.preventDefault();
              if (!match || !Number.isSafeInteger(iid)) return;
              void action.run(
                () =>
                  addIssueLink(
                    connection,
                    target,
                    match[1] ?? String(projectId),
                    iid,
                    type,
                  ),
                () => {
                  setReference('');
                  setAdding(false);
                  links.reload();
                },
              );
            }}
          >
            <label className="issue-field">
              {t('issues.reference')}
              <input
                className="glass-input issue-input"
                required
                placeholder="group/project#123"
                value={reference}
                onChange={(event) => setReference(event.target.value)}
              />
            </label>
            <label className="issue-field">
              {t('issues.linkType')}
              <select
                className="glass-input issue-input"
                value={type}
                onChange={(event) =>
                  setType(event.target.value as IssueLinkType)
                }
              >
                {linkTypes.map((value) => (
                  <option key={value} value={value}>
                    {t(`issues.link.${value}`)}
                  </option>
                ))}
              </select>
            </label>
            <div className="flex gap-2">
              <button
                className="glass-control issue-button"
                type="submit"
                disabled={
                  action.pending || !match || !Number.isSafeInteger(iid)
                }
              >
                {t('common.save')}
              </button>
              <button
                className="glass-control issue-button"
                type="button"
                disabled={action.pending}
                onClick={() => setAdding(false)}
              >
                {t('common.cancel')}
              </button>
            </div>
          </form>
        )}
        <IssueError error={links.error} retry={links.reload} />
        <IssueError error={action.error} />
        {links.loading && !links.data && (
          <p className="text-fg-muted text-sm">{t('common.loading')}</p>
        )}
        {links.data?.length === 0 && (
          <p className="text-fg-muted text-sm">{t('issues.none')}</p>
        )}
        <ul className="space-y-2">
          {links.data?.map((link) => (
            <li
              key={link.issue_link_id}
              className="flex items-start gap-2 text-sm"
            >
              <div className="min-w-0 flex-1">
                <p className="text-fg-muted text-xs">
                  {t(`issues.link.${link.link_type}`)}
                </p>
                <button
                  className="break-words text-left text-brand hover:underline"
                  type="button"
                  onClick={() =>
                    workspace.navigation.issues.open(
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
                className="glass-control issue-button px-2"
                aria-label={t('issues.removeLink', { iid: link.iid })}
                disabled={action.pending}
                onClick={() => {
                  void action.run(
                    () =>
                      removeIssueLink(connection, target, link.issue_link_id),
                    links.reload,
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
  },
);
