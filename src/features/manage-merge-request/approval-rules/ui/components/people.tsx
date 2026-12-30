import { For } from 'solid-js';
import type { Approver } from '@/shared/api/gitlab/endpoints/merge-requests/approval-rules/contracts';

export function People(props: { label: string; items: Approver[] }) {
  return (
    <div class="min-w-0">
      <p class="gh-hint">{props.label}</p>
      <ul class="approval-people mt-1 flex flex-wrap gap-1">
        <For each={props.items}>
          {(item) => (
            <li
              title={item.name}
              class="max-w-full rounded-md bg-canvas-muted px-2 py-1 text-xs"
            >
              @{item.path}
            </li>
          )}
        </For>
      </ul>
    </div>
  );
}
