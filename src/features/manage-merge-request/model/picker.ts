import { createMemo, createSignal } from 'solid-js';
import type { GitLabUserDC } from '@/shared/api/gitlab/data-contracts';

export interface Choice {
  id: string;
  name: string;
  user?: Partial<GitLabUserDC>;
  color?: string;
  branch?: boolean;
  primary?: boolean;
}

export function memberChoices(members: Partial<GitLabUserDC>[]) {
  const choices = new Map<string, Choice>();
  for (const user of members) {
    if (!user.id) continue;
    const id = String(user.id);
    choices.set(id, { id, name: user.name || user.username || `#${id}`, user });
  }
  return [...choices.values()];
}

export function toggleChoice(
  selected: string[],
  id: string,
  multiple: boolean,
) {
  if (selected.includes(id)) return selected.filter((key) => key !== id);
  return multiple ? [...selected, id] : [id];
}

export function createPicker(
  options: () => Choice[],
  select: (item: Choice) => void,
) {
  const [open, setOpen] = createSignal(false);
  const [term, setTerm] = createSignal('');
  const [index, setIndex] = createSignal(0);
  const [limit, setLimit] = createSignal(60);
  const matches = createMemo(() => {
    const query = term().trim().toLowerCase();
    if (!query) return options();
    return options().filter(
      (item) =>
        item.name.toLowerCase().includes(query) ||
        (item.user?.username &&
          `@${item.user.username.toLowerCase()}`.includes(query)),
    );
  });
  const visible = createMemo(() => matches().slice(0, limit()));
  const search = (text: string) => {
    setIndex(0);
    setLimit(60);
    setTerm(text);
    setOpen(true);
  };
  const close = () => setOpen(false);
  const more = () => setLimit((count) => count + 60);
  function keyDown(event: KeyboardEvent) {
    if (event.isComposing) return;
    if (event.key === 'Tab') return close();
    if (!open()) {
      if (event.key !== 'ArrowDown' && event.key !== 'ArrowUp') return;
      event.preventDefault();
      search('');
      return;
    }
    if (event.key === 'Enter') {
      event.preventDefault();
      const item = visible()[index()];
      if (item) select(item);
    }
    if (event.key !== 'ArrowDown' && event.key !== 'ArrowUp') return;
    event.preventDefault();
    const next = Math.max(0, index() + (event.key === 'ArrowDown' ? 1 : -1));
    if (next >= limit()) more();
    if (next < visible().length) setIndex(next);
  }
  return {
    open,
    search,
    term,
    index,
    setIndex,
    visible,
    close,
    more,
    keyDown,
    select,
  };
}
export type Picker = ReturnType<typeof createPicker>;
