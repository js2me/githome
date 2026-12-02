import { describe, expect, it } from 'vitest';
import {
  type ProjectVisit,
  rankedProjectIds,
  recordProjectVisit,
} from './project-usage';

describe('project usage', () => {
  it('sorts by visit count, then by recency, without mixing accounts', () => {
    let history: ProjectVisit[] = [];
    for (const projectId of [2, 2, 1, 3]) {
      history = recordProjectVisit(history, 'alpha', projectId);
    }
    history = recordProjectVisit(history, 'beta', 1);

    expect(rankedProjectIds(history, 'alpha')).toEqual([2, 3, 1]);
    expect(rankedProjectIds(history, 'beta')).toEqual([1]);
  });

  it('retains at most 300 projects and evicts the least recently visited', () => {
    let history: ProjectVisit[] = [];
    for (let id = 1; id <= 300; id++) {
      history = recordProjectVisit(history, 'alpha', id);
    }
    history = recordProjectVisit(history, 'alpha', 1);
    history = recordProjectVisit(history, 'beta', 301);

    expect(history).toHaveLength(300);
    expect(history.slice(0, 2)).toEqual([
      { account: 'beta', projectId: 301, count: 1 },
      { account: 'alpha', projectId: 1, count: 2 },
    ]);
    expect(history.some(({ projectId }) => projectId === 2)).toBe(false);
  });
});
