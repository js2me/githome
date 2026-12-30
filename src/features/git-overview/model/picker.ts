import {
  actionBound,
  observable,
  observableRef,
  runInAction,
} from '@xmob/core';
import { createRef } from 'yummies/mobx';
import { localError, unwrapLocal } from '@/features/local-copies/model/context';
import { localCopiesApi } from '@/shared/lib/local-copies/platform';
import { type Match, matchCopies } from './discovery';
import type { GitOverviewVM } from './vm';

export class CopyPicker {
  readonly dialog = createRef<HTMLDialogElement>();
  private readonly api = localCopiesApi();
  @observableRef accessor matches: Match[] = [];
  @observable accessor busy = false;
  @observable accessor error = '';
  readonly checked = observable.set<string>();

  constructor(private readonly overview: GitOverviewVM) {}
  get available() {
    return this.api?.pickCopies && !!this.api.registerCopy;
  }
  get selected() {
    return this.matches.filter(
      (match) => match.project && this.checked.has(match.id),
    );
  }
  @actionBound toggle(id: string) {
    if (!this.checked.delete(id)) this.checked.add(id);
  }
  @actionBound reset() {
    this.checked.clear();
    this.matches = [];
    this.error = '';
  }
  @actionBound async pick() {
    const connection = this.overview.globals.stores.settings.activeConnection;
    if (!this.api?.pickCopies || !connection || this.busy || this.overview.busy)
      return;
    this.reset();
    this.busy = true;
    try {
      const list = unwrapLocal(await this.api.pickCopies(connection.id));
      const matches = await matchCopies(
        list,
        connection,
        this.overview.abortSignal,
      );
      runInAction(() => {
        this.matches = matches;
        for (const match of matches)
          if (match.project) this.checked.add(match.id);
      });
      if (matches.length && !this.overview.abortSignal.aborted)
        this.dialog.current?.showModal();
    } catch (error) {
      runInAction(() => {
        this.error = localError(error);
      });
    } finally {
      runInAction(() => {
        this.busy = false;
      });
    }
  }
  @actionBound async save() {
    const connection = this.overview.globals.stores.settings.activeConnection;
    if (
      !this.api?.registerCopy ||
      !connection ||
      this.busy ||
      this.overview.busy
    )
      return;
    this.busy = true;
    this.error = '';
    let saved = false;
    try {
      for (const match of this.selected) {
        this.overview.abortSignal.throwIfAborted();
        if (!match.project) continue;
        unwrapLocal(
          await this.api.registerCopy(
            match.id,
            match.project.id,
            connection.id,
          ),
        );
        saved = true;
        runInAction(() => {
          this.matches = this.matches.filter((item) => item.id !== match.id);
        });
      }
      this.reset();
      this.dialog.current?.close();
      this.overview.setFilter('', 'all');
    } catch (error) {
      runInAction(() => {
        this.error = localError(error);
      });
    } finally {
      runInAction(() => {
        this.busy = false;
      });
      if (saved && !this.overview.abortSignal.aborted)
        await this.overview.run();
    }
  }
}
