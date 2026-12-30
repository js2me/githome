import { useViewModel } from 'mobx-view-model-solid';
import { createMemo, createResource, For, Show } from 'solid-js';
import {
  getIssueAssignees,
  getIssueLabels,
  getIssueMilestones,
} from '@/shared/api/gitlab/endpoints/issues/issues';
import { t } from '@/shared/lib/i18n';
import { Flag, Person, Persons, Tag } from '@/shared/lib/solid/icons';
import { memberChoices } from '../../../model/picker';
import { MetadataField } from '../../../ui/components/picker/metadata-field';
import { type BulkDraft, type ChangeKind, needsValues } from '../../model/plan';
import { BulkEditorVM } from '../../model/vm';

export function BulkFields() {
  const model = useViewModel(BulkEditorVM);
  const { project, connection } = model.payload;
  const signal = model.unmountSignal;
  const [users, { refetch: reloadUsers }] = createResource(() =>
    getIssueAssignees(connection, project.id, signal),
  );
  const [labels, { refetch: reloadLabels }] = createResource(() =>
    getIssueLabels(connection, project.id, signal),
  );
  const [milestones, { refetch: reloadMilestones }] = createResource(() =>
    getIssueMilestones(connection, project.id, signal),
  );
  const people = createMemo(() =>
    memberChoices(users.error || users.loading ? [] : (users() ?? [])),
  );
  const milestonesList = createMemo(() =>
    (milestones.error || milestones.loading ? [] : (milestones() ?? [])).map(
      (item) => ({ id: String(item.id), name: item.title }),
    ),
  );
  const tags = createMemo(() =>
    (labels.error || labels.loading ? [] : (labels() ?? []))
      .filter((label) => !label.archived && !label.name.includes(','))
      .map((label) => ({
        id: String(label.id),
        name: label.name,
        color: label.color,
      })),
  );
  return (
    <section class="bulk-fields">
      <label>
        {t('mrBulk.state')}
        <select
          class="gh-input"
          name="state"
          value={model.draft.state}
          onChange={(event) =>
            model.change({
              state: event.currentTarget.value as BulkDraft['state'],
            })
          }
        >
          <option value="keep">{t('mrBulk.keep')}</option>
          <option value="close">{t('mrBulk.close')}</option>
          <option value="reopen">{t('mrBulk.reopen')}</option>
        </select>
      </label>
      <label>
        {t('mrBulk.subscription')}
        <select
          class="gh-input"
          name="subscription"
          value={model.draft.subscription}
          onChange={(event) =>
            model.change({
              subscription: event.currentTarget
                .value as BulkDraft['subscription'],
            })
          }
        >
          <option value="keep">{t('mrBulk.keep')}</option>
          <option value="subscribe">{t('issues.subscribe')}</option>
          <option value="unsubscribe">{t('issues.unsubscribe')}</option>
        </select>
      </label>
      <For each={['assignees', 'reviewers', 'milestone'] as const}>
        {(field) => {
          const goal = field === 'milestone';
          const label = () =>
            t(
              goal
                ? 'issues.milestone'
                : field === 'reviewers'
                  ? 'review.reviewers'
                  : 'review.assignees',
            );
          const catalog = goal ? milestones : users;
          const selected = () => model.draft[field];
          return (
            <div>
              <label>
                {label()}
                <select
                  class="gh-input"
                  name={field}
                  value={selected().kind}
                  onChange={(event) =>
                    model.select(field, {
                      kind: event.currentTarget.value as ChangeKind,
                      items: [],
                    })
                  }
                >
                  <option value="keep">{t('mrBulk.keep')}</option>
                  {!goal && <option value="add">{t('mrBulk.add')}</option>}
                  {!goal && (
                    <option value="remove">{t('mrBulk.remove')}</option>
                  )}
                  <option value="set">{t('mrBulk.set')}</option>
                  <option value="clear">{t('mrBulk.clear')}</option>
                </select>
              </label>
              <Show when={needsValues(selected().kind)}>
                <div data-bulk-choice={field}>
                  <MetadataField
                    label={label()}
                    icon={
                      goal ? (
                        <Flag />
                      ) : field === 'reviewers' ? (
                        <Persons />
                      ) : (
                        <Person />
                      )
                    }
                    placeholder={t(
                      goal
                        ? 'mrManage.findMilestone'
                        : 'mrMetadata.searchUsers',
                    )}
                    selected={selected().items}
                    choices={goal ? milestonesList() : people()}
                    multiple={!goal}
                    loading={catalog.loading}
                    failed={!!catalog.error}
                    onChange={(items) =>
                      model.select(field, { ...selected(), items })
                    }
                  />
                </div>
              </Show>
            </div>
          );
        }}
      </For>
      <For each={['addLabels', 'removeLabels'] as const}>
        {(field) => (
          <div data-bulk-choice={field}>
            <MetadataField
              label={t(`mrBulk.${field}`)}
              icon={<Tag />}
              placeholder={t('mrMetadata.searchLabels')}
              selected={model.draft[field]}
              choices={tags()}
              multiple
              loading={labels.loading}
              failed={!!labels.error}
              onChange={(items) => model.selectLabels(field, items)}
            />
          </div>
        )}
      </For>
      {(users.error || labels.error || milestones.error) && (
        <p class="gh-error" role="alert">
          {t('issues.metadataError')}{' '}
          <button
            class="gh-btn gh-btn-sm"
            type="button"
            onClick={() => {
              if (users.error) void reloadUsers();
              if (labels.error) void reloadLabels();
              if (milestones.error) void reloadMilestones();
            }}
          >
            {t('common.retry')}
          </button>
        </p>
      )}
    </section>
  );
}
