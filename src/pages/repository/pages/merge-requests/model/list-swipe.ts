import type { ElementEvent } from '@/shared/lib/solid/dom';

const directionSlop = 12;
const switchDistance = 48;
const horizontalBias = 1.4;
export class MrListSwipe {
  private start?: {
    id: number;
    x: number;
    y: number;
    horizontal: boolean;
  };
  private suppressClick = false;
  constructor(private readonly switchFilter: (step: 1 | -1) => void) {}
  readonly onPointerDown = (event: ElementEvent<PointerEvent, Element>) => {
    this.start = undefined;
    this.suppressClick = false;
    if (
      event.pointerType !== 'touch' ||
      !event.isPrimary ||
      !(event.target instanceof Element) ||
      event.target.closest(
        'form, a, [data-mr-filter-summary], [aria-haspopup], [role="dialog"], [contenteditable]',
      )
    )
      return;
    this.start = {
      id: event.pointerId,
      x: event.clientX,
      y: event.clientY,
      horizontal: false,
    };
  };
  readonly onPointerMove = (event: ElementEvent<PointerEvent, Element>) => {
    const start = this.start;
    if (!start || start.id !== event.pointerId || start.horizontal) return;
    const x = Math.abs(event.clientX - start.x);
    const y = Math.abs(event.clientY - start.y);
    if (Math.max(x, y) < directionSlop) return;
    if (x >= y * horizontalBias) start.horizontal = true;
    else this.start = undefined;
  };
  readonly onPointerUp = (event: ElementEvent<PointerEvent, Element>) => {
    const start = this.start;
    if (!start || start.id !== event.pointerId) return;
    this.start = undefined;
    if (!start.horizontal) return;
    this.suppressClick = true;
    const dx = event.clientX - start.x;
    const dy = event.clientY - start.y;
    if (Math.abs(dx) < Math.max(switchDistance, Math.abs(dy) * horizontalBias))
      return;
    const rtl = getComputedStyle(event.currentTarget).direction === 'rtl';
    this.switchFilter(dx < 0 !== rtl ? 1 : -1);
  };
  readonly onPointerCancel = () => {
    this.start = undefined;
  };
  readonly onClickCapture = (event: ElementEvent<MouseEvent, Element>) => {
    // A touch drag with native horizontal panning disabled can still emit a click.
    if (!this.suppressClick || event.detail === 0) return;
    this.suppressClick = false;
    event.preventDefault();
    event.stopPropagation();
  };
  readonly revealFilter = (button: HTMLButtonElement | null) => {
    const strip = button?.parentElement;
    if (!strip || !button || strip.scrollWidth <= strip.clientWidth) return;
    const tab = button.getBoundingClientRect();
    const frame = strip.getBoundingClientRect();
    if (tab.left < frame.left) strip.scrollLeft += tab.left - frame.left;
    else if (tab.right > frame.right)
      strip.scrollLeft += tab.right - frame.right;
  };
}
