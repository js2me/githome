const LINE_DWELL_MS = 650;
const FINAL_PAUSE_MS = 1_500;

// Use row identities, not scroll distance. Virtual rows can disappear from the
// DOM and a jump can pass hundreds of lines without showing any of them.
export class ReviewExposure {
  private readonly viewed = new Set<string>();
  private visibleSince = new Map<string, number>();
  private completeSince?: number;

  constructor(
    readonly source: unknown,
    readonly total: number,
  ) {}

  sample(visible: Iterable<string>, now: number) {
    const next = new Map<string, number>();
    for (const id of visible) {
      if (this.viewed.has(id)) continue;
      const since = this.visibleSince.get(id) ?? now;
      if (now - since >= LINE_DWELL_MS) this.viewed.add(id);
      else next.set(id, since);
    }
    this.visibleSince = next;
    if (this.complete) this.completeSince ??= now;
  }

  leaveViewport() {
    this.visibleSince.clear();
  }

  pause() {
    this.leaveViewport();
    this.completeSince = undefined;
  }

  get complete() {
    return this.total > 0 && this.viewed.size === this.total;
  }

  finished({
    movedPast,
    canFinishInPlace,
    now,
  }: {
    movedPast: boolean;
    canFinishInPlace: boolean;
    now: number;
  }) {
    return (
      this.complete &&
      this.completeSince !== undefined &&
      (movedPast ||
        (canFinishInPlace && now - this.completeSince >= FINAL_PAUSE_MS))
    );
  }
}
