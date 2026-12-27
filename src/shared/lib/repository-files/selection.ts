import { type IObservableValue, observable, runInAction } from '@xmob/core';

export interface FileSearchTarget {
  query: string;
  startLine: number;
}

export interface FileSelection {
  account: string;
  repository: number | string;
  path: string;
  target?: FileSearchTarget;
}

const selections = new WeakMap<
  object,
  IObservableValue<FileSelection | null>
>();

export function fileSelection(scope: object) {
  let selection = selections.get(scope);
  if (!selection) {
    selection = observable.box<FileSelection | null>(null, { deep: false });
    selections.set(scope, selection);
  }
  return selection;
}

export function requestFileSelection(scope: object, selection: FileSelection) {
  runInAction(() => fileSelection(scope).set(selection));
}
