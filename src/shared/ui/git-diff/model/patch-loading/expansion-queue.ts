// Background work must not occupy the lane reserved for the file the user opens.
export class DiffExpansionQueue<T extends object> {
  private readonly pending = new Set<T>();
  private selected?: T;
  private background = 0;
  private foreground = false;

  constructor(
    private readonly expand: (value: T, priority: boolean) => Promise<void>,
    private readonly backgroundLimit: number,
  ) {}

  enqueue(value: T) {
    this.pending.add(value);
    this.drain();
  }

  prioritize(value: T) {
    if (!this.pending.has(value)) return;
    this.selected = value;
    this.drain();
  }

  cancel(value: T) {
    this.pending.delete(value);
    if (this.selected === value) this.selected = undefined;
  }

  private drain() {
    if (this.selected && !this.foreground) {
      const value = this.selected;
      this.cancel(value);
      this.foreground = true;
      this.launch(value, true, () => {
        this.foreground = false;
      });
    }

    while (this.background < this.backgroundLimit && this.pending.size) {
      const value = this.selected ?? this.pending.values().next().value!;
      const priority = this.selected === value;
      this.cancel(value);
      this.background++;
      this.launch(value, priority, () => {
        this.background--;
      });
    }
  }

  private launch(value: T, priority: boolean, onFinish: () => void) {
    void this.expand(value, priority)
      .catch(() => undefined)
      .finally(() => {
        onFinish();
        this.drain();
      });
  }
}
