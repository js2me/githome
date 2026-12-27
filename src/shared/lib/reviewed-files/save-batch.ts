import {
  actionBound,
  observable,
  observableRef,
  runInAction,
} from '@xmob/core';
import { LocalizedError } from '@/shared/lib/i18n/localized-error';
import {
  formatReviewedFiles,
  mergeReviewActivity,
  type ReviewActivity,
  type ReviewedFile,
  readReviewNote,
} from './note';

const BATCH_WINDOW_MS = 300;
const localNoteLocks = new Map<string, Promise<void>>();

const withReviewNoteLock = async (key: string, run: () => Promise<void>) => {
  const locks = globalThis.navigator?.locks;
  if (locks) return locks.request(key, run);

  const task = (localNoteLocks.get(key) ?? Promise.resolve()).then(run);
  const tail = task.catch(() => undefined);
  localNoteLocks.set(key, tail);
  try {
    await task;
  } finally {
    if (localNoteLocks.get(key) === tail) localNoteLocks.delete(key);
  }
};

type ReviewChange = {
  reviewed: boolean;
  head: string;
  base: string | null;
  file: Promise<PromiseSettledResult<ReviewedFile | null>>;
};

type ReviewNote = { id: number; body: string };

type SaveContext<Note extends ReviewNote> = {
  readNote: () => Note | undefined;
  getMessage?: () => string;
  lookup?: {
    key: string;
    find: () => Promise<Note | undefined>;
  };
  saveNote: (body: string, id?: number) => Promise<Note>;
  onSaved: () => void;
};

export class ReviewSaveBatch<Note extends ReviewNote> {
  readonly pending = observable.map<string, ReviewChange>(undefined, {
    deep: false,
  });
  @observableRef accessor note: Note | undefined = undefined;
  @observableRef accessor failure: { path: string; error: Error } | null = null;
  @observableRef accessor pendingActivity: ReviewActivity | undefined;

  private queued = new Map<string, ReviewChange>();
  private queuedActivity?: ReviewActivity;
  private context?: SaveContext<Note>;
  private timer?: ReturnType<typeof setTimeout>;
  private writing = false;

  @actionBound
  enqueue(path: string, change: ReviewChange, context: SaveContext<Note>) {
    this.pending.set(path, change);
    this.queued.set(path, change);
    this.failure = null;
    this.schedule(context);
  }

  @actionBound
  enqueueActivity(activity: ReviewActivity, context: SaveContext<Note>) {
    this.queuedActivity = mergeReviewActivity(this.queuedActivity, activity);
    this.pendingActivity = mergeReviewActivity(this.pendingActivity, activity);
    this.schedule(context);
  }

  private schedule(context: SaveContext<Note>) {
    this.context = context;
    if (this.timer === undefined && !this.writing) {
      this.timer = setTimeout(this.flush, BATCH_WINDOW_MS);
    }
  }

  @actionBound
  async flush() {
    if (this.timer !== undefined) clearTimeout(this.timer);
    this.timer = undefined;
    if (this.writing || !this.context) return;

    const { context, queued: changes, queuedActivity } = this;
    this.context = undefined;
    this.queued = new Map();
    this.queuedActivity = undefined;
    this.writing = true;

    const complete = new Map<string, ReviewChange>();
    try {
      const prepared = await Promise.all(
        Array.from(changes, async ([path, change]) => ({
          path,
          change,
          result: await change.file,
        })),
      );
      const persist = async (note: Note | undefined, recovered = false) => {
        const previous = note ? readReviewNote(note.body) : null;
        const savedFiles = previous?.files ?? [];
        const files = new Map(savedFiles.map((file) => [file.path, file]));
        for (const { path, change, result } of prepared) {
          if (this.pending.get(path) !== change) continue;
          if (result.status === 'rejected') {
            runInAction(() => this.finish(path, change, result.reason));
            continue;
          }
          complete.set(path, change);
          if (result.value) {
            files.set(path, result.value);
          } else {
            files.delete(path);
          }
        }

        const activity = mergeReviewActivity(
          previous?.activity,
          queuedActivity,
        );
        const message = context.getMessage?.() ?? previous?.message;
        const body = formatReviewedFiles(files.values(), activity, message);
        const priorBody =
          note?.body ??
          formatReviewedFiles(savedFiles, previous?.activity, message);
        const saved =
          body !== priorBody
            ? await context.saveNote(body, note?.id)
            : undefined;
        if (saved && (!Number.isSafeInteger(saved.id) || saved.body !== body)) {
          throw new LocalizedError('review.couldNotSaveTheViewedStatus');
        }
        runInAction(() => {
          if (saved || recovered) this.note = saved ?? note;
          for (const [path, change] of complete) this.finish(path, change);
        });
        if (saved || recovered) context.onSaved();
      };

      const note = context.readNote();
      const lookup = context.lookup;
      if (note || !lookup) {
        await persist(note);
      } else {
        await withReviewNoteLock(lookup.key, async () => {
          const current = context.readNote();
          if (current) {
            await persist(current);
          } else {
            const existing = await lookup.find();
            await persist(existing, existing !== undefined);
          }
        });
      }
    } catch (error) {
      runInAction(() => {
        for (const [path, change] of changes) this.finish(path, change, error);
      });
    } finally {
      this.writing = false;
      runInAction(() => {
        this.pendingActivity = this.queuedActivity;
      });
      if (this.context) void this.flush();
    }
  }

  private finish(path: string, change: ReviewChange, error?: unknown) {
    if (this.pending.get(path) !== change) return;
    this.pending.delete(path);
    if (error !== undefined) {
      this.failure = {
        path,
        error:
          error instanceof Error
            ? error
            : new LocalizedError('review.couldNotSaveTheViewedStatus'),
      };
    }
  }
}
