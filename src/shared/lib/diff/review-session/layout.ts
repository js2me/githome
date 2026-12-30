export interface DiffFileLayout {
  height: number;
  scrollLeft: number;
}

export class ReviewDiffLayout {
  private readonly files = new Map<string, DiffFileLayout>();
  selectedFile?: string;

  file(key: string) {
    let placement = this.files.get(key);
    if (!placement) {
      placement = { height: 0, scrollLeft: 0 };
      this.files.set(key, placement);
    }
    return placement;
  }
}
