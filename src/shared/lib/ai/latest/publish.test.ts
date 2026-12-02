import { queryClient } from 'mobx-tanstack-query/preset';
import { afterEach, describe, expect, it } from 'vitest';
import { createAiReviewPublisher } from './publish';

const key = ['ai-review-publish-test'];
const revision = ({ head }: { head: string }) => head;
const initial = { head: 'A' };
const refreshed = { head: 'B' };

afterEach(() => queryClient.removeQueries({ queryKey: key }));

describe('put fresh review data into the rendered snapshot', () => {
  it('updates the revision when the active review has not been refreshed elsewhere', () => {
    queryClient.setQueryData(key, initial);
    const publish = createAiReviewPublisher(key, revision, () => true);
    publish?.(refreshed);
    expect(queryClient.getQueryData(key)).toEqual(refreshed);
  });

  it('does not overwrite an independent review refresh', () => {
    queryClient.setQueryData(key, initial);
    const publish = createAiReviewPublisher(key, revision, () => true);
    queryClient.setQueryData(key, { head: 'C' });
    publish?.(refreshed);
    expect(queryClient.getQueryData(key)).toEqual({ head: 'C' });
  });

  it('ignores refreshes started in or completed on a historical view', () => {
    queryClient.setQueryData(key, initial);
    expect(createAiReviewPublisher(key, revision, () => false)).toBeUndefined();

    let latestSelected = true;
    const publish = createAiReviewPublisher(
      key,
      revision,
      () => latestSelected,
    );
    latestSelected = false;
    publish?.(refreshed);
    expect(queryClient.getQueryData(key)).toEqual(initial);
  });
});
