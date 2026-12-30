import { actionBound, computed, observable, observableRef } from '@xmob/core';
import {
  type ConflictFile,
  hasConflictMarkers,
} from '@/shared/api/gitlab/endpoints/merge-requests/management/conflicts';

export type Resolution = 'upper' | 'lower' | 'both';

export function firstConflict(text: string) {
  // Accept only a complete pair with matching marker widths. Leave nested
  // conflicts, diff3 ancestors and partially edited markers to the user.
  const matches = text.matchAll(
    /^(<{7,}|={7,}|>{7,}|\|{7,})(?:[ \t].*)?(?:\n|$)/gm,
  );
  const start = matches.next().value;
  const middle = matches.next().value;
  const end = matches.next().value;
  if (
    !start ||
    !middle ||
    !end ||
    !start[1].startsWith('<') ||
    middle[1] !== '='.repeat(start[1].length) ||
    end[1] !== '>'.repeat(start[1].length)
  )
    return null;
  const after = end.index + end[0].length;
  const upper = text.slice(start.index + start[0].length, middle.index);
  const lower = text.slice(middle.index + middle[0].length, end.index);
  return {
    line: text.slice(0, start.index).split('\n').length,
    start: start.index,
    end: after,
    resolve(choice: Resolution) {
      return (
        text.slice(0, start.index) +
        (choice === 'upper'
          ? upper
          : choice === 'lower'
            ? lower
            : upper + lower) +
        text.slice(after)
      );
    },
  };
}

function fileState(file: ConflictFile) {
  const text = file.content.replace(/\r\n?/g, '\n');
  return {
    text,
    initial: text,
    pending: hasConflictMarkers(text),
    previous: undefined as string | undefined,
  };
}

export class ConflictDraft {
  @observable accessor index = 0;
  @observableRef accessor files: ReturnType<typeof fileState>[];

  constructor(readonly original: ConflictFile[]) {
    this.files = original.map(fileState);
  }
  get active() {
    return this.files[this.index];
  }
  get changed() {
    return this.files.some((file) => file.text !== file.initial);
  }
  get pending() {
    return this.files.filter((file) => file.pending).length;
  }
  @computed get block() {
    return firstConflict(this.active.text);
  }
  @actionBound select(index: number) {
    if (this.files[index]) this.index = index;
  }
  @actionBound edit(text: string, previous?: string) {
    const files = this.files.slice();
    files[this.index] = {
      ...this.active,
      text,
      previous,
      pending: hasConflictMarkers(text),
    };
    this.files = files;
  }
  @actionBound resolve(choice: Resolution) {
    if (this.block) this.edit(this.block.resolve(choice), this.active.text);
  }
  @actionBound undo() {
    if (this.active.previous !== undefined) this.edit(this.active.previous);
  }
}
