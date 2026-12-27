import { actionBound, observable } from '@xmob/core';
import { createRef } from 'yummies/mobx';
import type { ElementEvent } from '@/shared/lib/solid/dom';

const dayOffsets = new Map([
  ['ArrowUp', -1],
  ['ArrowDown', 1],
  ['ArrowLeft', -7],
  ['ArrowRight', 7],
]);
export class ActivityPanelModel {
  readonly dialog = createRef<HTMLDialogElement>();
  @observable
  accessor selectedDay: number | undefined;
  @actionBound
  open() {
    this.selectedDay = undefined;
    this.dialog.current?.showModal();
  }
  @actionBound
  close() {
    this.dialog.current?.close();
  }
  @actionBound
  selectDay(timestamp: number) {
    this.selectedDay = timestamp;
  }
  readonly moveDayFocus = (
    event: ElementEvent<KeyboardEvent, HTMLDivElement>,
  ) => {
    const { key, target } = event;
    const offset = dayOffsets.get(key);
    if (offset === undefined && key !== 'Home' && key !== 'End') return;
    if (!(target instanceof HTMLButtonElement)) return;
    const cells = Array.from(event.currentTarget.querySelectorAll('button'));
    const index = cells.indexOf(target);
    if (index < 0) return;
    event.preventDefault();
    const next =
      key === 'Home'
        ? 0
        : key === 'End'
          ? cells.length - 1
          : Math.max(0, Math.min(cells.length - 1, index + (offset ?? 0)));
    cells[next]?.focus();
  };
}
