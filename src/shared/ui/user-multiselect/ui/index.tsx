import type { JSX } from 'solid-js';
import { createMemo } from 'solid-js';
import type { GitLabUserDC } from '@/shared/api/gitlab/data-contracts';
import { t } from '@/shared/lib/i18n';
import { bindElement } from '@/shared/lib/solid/dom';
import { Magnifier } from '@/shared/lib/solid/icons';
import { type UserControls, UserOption } from './components/user-option';

interface Props {
  controls: UserControls;
  assigned: GitLabUserDC[];
  available: {
    user: GitLabUserDC;
    approvalRules?: string[];
  }[];
  assignedLabel: string;
  availableLabel: string;
  search: string;
  onSearch: (text: string) => void;
  autofocusInput?: (input: HTMLInputElement | null) => void;
  children?: JSX.Element;
  header?: JSX.Element;
  footer?: JSX.Element;
}
export function UserMultiselect(props: Props) {
  const focusInput = createMemo(
    () =>
      props.autofocusInput ??
      ((input: HTMLInputElement | null) => input?.focus()),
  );
  const focusSearch = (element: HTMLElement) =>
    focusInput()(
      element
        .closest('[data-user-picker]')
        ?.querySelector('input[type="search"]') ?? null,
    );
  const rowButtons = (element: HTMLElement) =>
    Array.from(
      element
        .closest('[data-user-picker]')
        ?.querySelectorAll<HTMLButtonElement>(
          '.mr-reviewer-results button[aria-pressed]:enabled',
        ) ?? [],
    );
  return (
    <div data-user-picker class="flex min-h-0 flex-col">
      <div class="grid shrink-0 gap-2 border-[var(--glass-border)] border-b px-3 py-2.5">
        {props.header}
        <div class="relative">
          <Magnifier
            aria-hidden="true"
            className="pointer-events-none absolute start-2.5 top-1/2 size-4 -translate-y-1/2 text-fg-muted"
          />
          <input
            ref={(element) => bindElement(element, () => props.autofocusInput)}
            type="search"
            class="glass-input w-full rounded-lg py-2 ps-8 pe-2 text-sm"
            aria-label={t('mrMetadata.searchUsers')}
            placeholder={t('mrMetadata.searchUsers')}
            value={props.search}
            onInput={(event) => props.onSearch(event.currentTarget.value)}
            onKeyDown={(event) => {
              if (event.key !== 'ArrowDown') return;
              const first = rowButtons(event.currentTarget)[0];
              if (!first) return;
              event.preventDefault();
              first.focus();
            }}
          />
        </div>
        {props.children}
      </div>
      <div
        aria-busy={props.controls.busy}
        class="mr-reviewer-results min-h-0 space-y-2 overflow-y-auto overscroll-contain p-2"
        onKeyDown={(event) => {
          const direction =
            event.key === 'ArrowDown' ? 1 : event.key === 'ArrowUp' ? -1 : 0;
          if (!direction || !(event.target instanceof HTMLButtonElement))
            return;
          const buttons = rowButtons(event.currentTarget);
          const index = buttons.indexOf(event.target);
          if (index < 0) return;
          event.preventDefault();
          if (index === 0 && direction === -1) focusSearch(event.currentTarget);
          else buttons[index + direction]?.focus();
        }}
      >
        {props.assigned.length > 0 && (
          <section>
            <h5 class="px-2 pb-1 font-semibold text-fg-muted text-xs">
              {props.assignedLabel}
            </h5>
            <ul aria-label={props.assignedLabel} class="grid gap-1">
              {props.assigned.map((user) => (
                <UserOption
                  user={user}
                  controls={props.controls}
                  selected
                  onKeyboardToggle={focusSearch}
                />
              ))}
            </ul>
          </section>
        )}
        <section>
          <h5 class="px-2 pb-1 font-semibold text-fg-muted text-xs">
            {props.availableLabel}
          </h5>
          {props.available.length > 0 && (
            <ul aria-label={props.availableLabel} class="grid gap-1">
              {props.available.map(({ user, approvalRules }) => (
                <UserOption
                  user={user}
                  approvalRules={approvalRules}
                  controls={props.controls}
                  selected={false}
                  onKeyboardToggle={focusSearch}
                />
              ))}
            </ul>
          )}
          {props.footer ??
            (!props.available.length && (
              <p class="p-2 text-fg-muted text-sm">
                {t('mrMetadata.noMatches')}
              </p>
            ))}
        </section>
      </div>
    </div>
  );
}
