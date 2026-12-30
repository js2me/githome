import { useViewModel } from 'mobx-view-model-solid';
import { createSignal, Show } from 'solid-js';
import { firstBranch } from '@/shared/api/gitlab/endpoints/repository/initial/commit';
import { t } from '@/shared/lib/i18n';
import { CodeFork } from '@/shared/lib/solid/icons';
import { FilesPageVM } from '../../../../model/vm';
import { NewBranchName } from '../new-branch-name';

export const CommitFields = () => {
  const model = useViewModel(FilesPageVM);
  const queue =
    model.operations.mode === 'queue' ? model.operations.queue : undefined;
  const branch = model.branchRef;
  const locked = () =>
    model.branchOptions.find((option) => option.name === branch)?.can_push ===
    false;
  const [create, setCreate] = createSignal(
    locked() || Boolean(queue && queue.branch !== branch),
  );
  const [draft, setDraft] = createSignal(
    queue && queue.branch !== branch
      ? queue.branch
      : branch
        ? ''
        : firstBranch(model.project),
  );
  const changeTarget = (next: boolean) => {
    setCreate(next);
    queue?.setBranch(next ? draft() : (branch ?? ''));
  };
  return (
    <div class="repository-commit-fields">
      <label class="gh-field">
        {t('files.message')}
        <textarea
          name="message"
          data-initial-focus
          class="gh-input"
          placeholder={t('files.messageHint')}
          rows={2}
          required
          value={queue?.message ?? (!branch ? t('initial.message') : '')}
          onInput={(e) => queue?.setMessage(e.currentTarget.value)}
        />
      </label>
      <div class="gh-field">
        <Show
          when={branch && !locked()}
          fallback={
            <span>{t(branch ? 'files.newBranch' : 'initial.branch')}</span>
          }
        >
          <span>{t('files.commitTarget')}</span>
          <div class="repository-commit-target">
            <label title={branch ?? ''}>
              <input
                type="radio"
                name="destination"
                value="current"
                checked={!create()}
                onChange={() => changeTarget(false)}
              />
              <CodeFork aria-hidden="true" />
              <span class="min-w-0 truncate font-mono">{branch}</span>
            </label>
            <label>
              <input
                type="radio"
                name="destination"
                value="new"
                checked={create()}
                onChange={() => changeTarget(true)}
              />
              {t('files.newBranch')}
            </label>
          </div>
        </Show>
        <Show
          when={create() || locked() || !branch}
          fallback={<input type="hidden" name="branch" value={branch ?? ''} />}
        >
          <NewBranchName
            value={draft()}
            onInput={(value) => {
              setCreate(true);
              setDraft(value);
              queue?.setBranch(value);
            }}
          />
          <Show when={locked()}>
            <span class="gh-hint">{t('files.noDirectPush')}</span>
          </Show>
          <Show
            when={
              branch && model.defaultBranch && model.operations.canCreateRequest
            }
          >
            <label class="repository-commit-request">
              <input
                type="checkbox"
                name="openRequest"
                checked={queue?.openRequest ?? false}
                onChange={(event) =>
                  queue?.setOpenRequest(event.currentTarget.checked)
                }
              />
              <span class="grid min-w-0 gap-1">
                {t('files.openRequest')}
                <span class="gh-hint wrap-anywhere">
                  {t('review.mergeTargetBranch')} ·{' '}
                  <bdi dir="ltr">{model.defaultBranch}</bdi>
                  {model.project?.forked_from_project && (
                    <> · {t('files.chooseRequestProject')}</>
                  )}
                </span>
              </span>
            </label>
          </Show>
        </Show>
      </div>
    </div>
  );
};
