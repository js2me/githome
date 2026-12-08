import { expect, it } from 'vitest';
import { DiffExpansionQueue } from './expansion-queue';

const setup = () => {
  const files = Array.from({ length: 6 }, (_, id) => ({ id }));
  const started: number[] = [];
  const finish = new Map<number, () => void>();
  const queue = new DiffExpansionQueue<(typeof files)[number]>(
    ({ id }) =>
      new Promise((resolve) => {
        started.push(id);
        finish.set(id, resolve);
      }),
    2,
  );
  for (const file of files) queue.enqueue(file);
  return {
    queue,
    files,
    started,
    finish: async (id: number) => {
      finish.get(id)!();
      await new Promise((resolve) => setTimeout(resolve, 0));
    },
  };
};

it('starts the selected patch without waiting for background downloads', () => {
  const { queue, files, started } = setup();
  expect(started).toEqual([0, 1]);
  queue.prioritize(files[5]);
  queue.prioritize(files[5]);
  expect(started).toEqual([0, 1, 5]);
});

it('gives the next free lane to the latest selection without unbounded work', async () => {
  const { queue, files, started, finish } = setup();
  queue.prioritize(files[5]);
  queue.prioritize(files[4]);
  queue.prioritize(files[3]);
  expect(started).toEqual([0, 1, 5]);
  await finish(0);
  expect(started).toEqual([0, 1, 5, 3]);
  await finish(5);
  expect(started).toEqual([0, 1, 5, 3]);
  await finish(1);
  expect(started).toEqual([0, 1, 5, 3, 2]);
});

it('drops queued work when a file is removed before its patch starts', async () => {
  const { queue, files, started, finish } = setup();
  queue.prioritize(files[5]);
  queue.prioritize(files[4]);
  queue.cancel(files[4]);
  await finish(5);
  expect(started).toEqual([0, 1, 5]);
});
