import { createUniqueId, type Resource, Show } from 'solid-js';
import type { GitLabBranchDC } from '@/shared/api/gitlab/data-contracts';
import { t } from '@/shared/lib/i18n';
import { bindElement } from '@/shared/lib/solid/dom';
import { ChevronDown, CodeFork, Lock } from '@/shared/lib/solid/icons';
import { supportsPopover } from '@/shared/ui/popup/model/position-panel';
import { Popup } from '@/shared/ui/popup/ui';
import { createPicker } from '../../../model/picker';
import { ChoiceList } from './choice-list';

export function BranchField(props: {
  name: 'source' | 'target' | 'branch';
  value: string;
  onChange: (name: string) => void;
  branches: Resource<GitLabBranchDC[]>;
  readOnly?: boolean;
  invalid?: boolean;
}) {
  const id = createUniqueId();
  const inputId = createUniqueId();
  const label = () =>
    t(
      props.name === 'source'
        ? 'review.mergeSourceBranch'
        : 'review.mergeTargetBranch',
    );
  const picker = createPicker(
    () =>
      props.branches.loading || props.branches.error
        ? []
        : (props.branches() ?? []).map((branch) => ({
            id: branch.name,
            name: branch.name,
            branch: true,
            primary: branch.default,
          })),
    (item) => {
      props.onChange(item.id);
      picker.close();
    },
  );
  return (
    <div class="gh-field min-w-0">
      <label for={inputId}>{label()}</label>
      <Popup isOpen={picker.open()} onClose={picker.close}>
        <Popup.Trigger>
          {(ref) => (
            <div class="relative">
              <CodeFork
                className="start-2.5 mr-branch-icon"
                aria-hidden="true"
              />
              <input
                id={inputId}
                ref={(element) => bindElement(element, () => ref)}
                class="gh-input mr-branch"
                name={props.name}
                role={props.readOnly ? undefined : 'combobox'}
                aria-controls={picker.open() ? id : undefined}
                aria-expanded={props.readOnly ? undefined : picker.open()}
                aria-autocomplete={props.readOnly ? undefined : 'list'}
                aria-activedescendant={
                  picker.open() && picker.visible().length
                    ? `${id}-${picker.index()}`
                    : undefined
                }
                aria-invalid={props.invalid || undefined}
                title={props.value || undefined}
                value={props.value}
                placeholder={t('mrManage.pickBranch')}
                spellcheck={false}
                autocomplete="off"
                autocapitalize="off"
                required
                readOnly={props.readOnly}
                onClick={() => {
                  if (!props.readOnly) picker.search('');
                }}
                onInput={(event) => {
                  const name = event.currentTarget.value;
                  props.onChange(name);
                  picker.search(name);
                }}
                onKeyDown={(event) => {
                  if (!props.readOnly) picker.keyDown(event);
                }}
              />
              {props.readOnly ? (
                <Lock className="end-2.5 mr-branch-icon" aria-hidden="true" />
              ) : (
                <ChevronDown
                  className="end-2.5 mr-branch-icon"
                  aria-hidden="true"
                />
              )}
            </div>
          )}
        </Popup.Trigger>
        <Popup.Panel
          floating={supportsPopover}
          ariaLabel={label()}
          className="mr-choices"
        >
          <Show
            when={!props.branches.loading && !props.branches.error}
            fallback={
              <p role="status" class="p-3 text-fg-muted">
                {t(
                  props.branches.error
                    ? 'mrManage.branchError'
                    : 'common.loading',
                )}
              </p>
            }
          >
            <ChoiceList
              picker={picker}
              id={id}
              label={label()}
              selected={[props.value]}
            />
          </Show>
        </Popup.Panel>
      </Popup>
    </div>
  );
}
