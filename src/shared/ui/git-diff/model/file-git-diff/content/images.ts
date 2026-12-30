import {
  actionBound,
  compareShallow,
  computed,
  observable,
  observableRef,
  reaction,
  runInAction,
} from '@xmob/core';
import { ImagePreviewLimit } from '@/shared/lib/diff/images/limits';
import { LocalizedError } from '@/shared/lib/i18n/localized-error';
import { isImagePath } from '@/shared/lib/image-path';
import { isOnline } from '@/shared/lib/query/connectivity';
import type {
  ImageComparison,
  ImageMode,
  ReadyImage,
} from '../../images/comparison';
import { ImageDiscussions } from '../../images/notes';
import { MissingLfsImage, prepareImage } from '../../images/preview';
import type { FileGitDiff } from '..';
import { DisposableModel } from '../disposable';

export type DiffImageLoader = (
  path: string,
  ref: string,
  signal: AbortSignal,
) => Promise<Blob>;

type ImageSide = 'before' | 'after';

export type DiffImagePreview =
  | {
      status:
        | 'missing'
        | 'unavailable'
        | 'loading'
        | 'error'
        | 'offline'
        | 'large'
        | 'lfs'
        | 'invalid';
    }
  | ReadyImage;

interface ImageSource {
  beforePath: string | null;
  afterPath: string | null;
  baseRef?: string | null;
  headRef?: string | null;
  load?: DiffImageLoader;
}

export class FileGitDiffImages extends DisposableModel {
  readonly notes: ImageDiscussions;
  @observableRef accessor before: DiffImagePreview = { status: 'loading' };
  @observableRef accessor after: DiffImagePreview = { status: 'loading' };
  @observable accessor visible = false;
  @observable private accessor near = false;
  @observableRef accessor opened: { url?: string; title: string } | null = null;
  @observable accessor mode: ImageMode = 'split';
  @observable accessor position = 50;
  private visibilityObserver?: IntersectionObserver;
  private source?: ImageSource;

  @computed get comparison(): ImageComparison | undefined {
    if (this.before.status !== 'ready' || this.after.status !== 'ready')
      return undefined;
    return {
      pair: { before: this.before, after: this.after },
      mode: this.mode,
      position: this.position,
      onMode: this.setMode,
      onPosition: this.setPosition,
    };
  }

  @actionBound setMode(mode: ImageMode) {
    if (mode !== this.mode) this.notes.choosing = false;
    this.mode = mode;
  }

  @actionBound setPosition(position: number) {
    if (Number.isFinite(position)) {
      this.position = Math.min(100, Math.max(0, Math.round(position)));
    }
  }

  @actionBound openComparison() {
    if (!this.comparison) return;
    this.notes.choosing = false;
    this.opened = { title: this.comparison.pair.after.path };
  }

  @actionBound open(url: string, title: string) {
    this.notes.choosing = false;
    this.opened = { url, title };
  }

  @actionBound close() {
    this.notes.choosing = false;
    this.opened = null;
  }

  @actionBound attach(container: HTMLDivElement | null) {
    this.visibilityObserver?.disconnect();
    this.visibilityObserver = undefined;
    this.near = false;
    if (!container) {
      this.close();
      return;
    }
    if (typeof IntersectionObserver === 'undefined') {
      this.show();
      return;
    }
    this.visibilityObserver = new IntersectionObserver(
      ([entry], observer) => {
        if (observer !== this.visibilityObserver) return;
        if (entry?.isIntersecting) this.show();
        else
          runInAction(() => {
            this.near = false;
          });
      },
      { rootMargin: '240px 0px' },
    );
    this.visibilityObserver.observe(container);
  }

  private controller?: AbortController;

  constructor(file: FileGitDiff) {
    super();
    this.notes = new ImageDiscussions(file);
    this.disposers.push(
      reaction(
        () => {
          if (!this.visible) return null;

          const {
            change,
            parent: { payload },
          } = file;
          return {
            beforePath: change.new_file ? null : change.old_path,
            afterPath: change.deleted_file ? null : change.new_path,
            baseRef: payload.baseRef,
            headRef: payload.headRef,
            load: payload.loadFileImage,
          };
        },
        (source) => {
          if (!source) return;

          this.clearImages();
          this.source = source;
          this.controller = new AbortController();
          void this.loadSide('before');
          void this.loadSide('after');
        },
        { equals: compareShallow },
      ),
      reaction(
        () => this.near && isOnline(),
        (connected) => {
          if (!connected) return;
          if (this.before.status === 'offline') this.retry('before');
          if (this.after.status === 'offline') this.retry('after');
        },
      ),
    );
  }

  @actionBound
  show() {
    this.visible = true;
    this.near = true;
  }

  @actionBound retry(side: ImageSide) {
    const { status } = this[side];
    if (status === 'error' || status === 'offline') void this.loadSide(side);
  }

  @actionBound
  decodeFailed(side: ImageSide, url: string) {
    const preview = this[side];
    if (preview.status === 'ready' && preview.url === url) {
      this.close();
      this.mode = 'split';
      URL.revokeObjectURL(url);
      this[side] = { status: 'invalid' };
    }
  }

  protected override onDispose() {
    this.visibilityObserver?.disconnect();
    this.visibilityObserver = undefined;
    this.clearImages();
  }

  @actionBound
  private clearImages() {
    this.notes.reset();
    this.controller?.abort();
    this.controller = undefined;
    this.source = undefined;
    this.close();
    this.mode = 'split';
    this.position = 50;
    for (const preview of [this.before, this.after]) {
      if (preview.status === 'ready') URL.revokeObjectURL(preview.url);
    }
    this.before = { status: 'loading' };
    this.after = { status: 'loading' };
  }

  private async loadSide(side: ImageSide) {
    if (!this.source || !this.controller) return;
    const { signal } = this.controller;
    const { load, beforePath, afterPath, baseRef, headRef } = this.source;
    const path = side === 'before' ? beforePath : afterPath;
    const ref = side === 'before' ? baseRef : headRef;
    if (!path) {
      this[side] = { status: 'missing' };
      return;
    }
    if (!ref || !load || !isImagePath(path)) {
      this[side] = { status: 'unavailable' };
      return;
    }

    this[side] = { status: 'loading' };
    let received = false;
    try {
      const blob = await load(path, ref, signal);
      received = true;
      const { width, height, bytes, preview } = await prepareImage(
        path,
        blob,
        signal,
      );
      if (!signal.aborted) {
        const url = URL.createObjectURL(preview);
        runInAction(() => {
          this[side] = { status: 'ready', path, url, width, height, bytes };
        });
      }
    } catch (error) {
      if (!signal.aborted) {
        runInAction(() => {
          this[side] = {
            status:
              error instanceof ImagePreviewLimit
                ? 'large'
                : error instanceof MissingLfsImage
                  ? 'lfs'
                  : received
                    ? 'invalid'
                    : !isOnline() ||
                        (error instanceof LocalizedError &&
                          error.key === 'connection.offline')
                      ? 'offline'
                      : 'error',
          };
        });
      }
    }
  }
}
