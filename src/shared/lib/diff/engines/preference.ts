import { appStorage } from '@/shared/lib/storage';
import { defaultDiffEngine, diffEngineOptions } from './options';

const preference = appStorage.key<string>('diff-engine', defaultDiffEngine);
const findEngine = (value: string) =>
  diffEngineOptions.find(({ id }) => id === value)?.id;

export const getDiffEngine = () =>
  findEngine(preference.value) ?? defaultDiffEngine;

export const setDiffEngine = (value: string) => {
  const engine = findEngine(value);
  if (engine) preference.value = engine;
};
