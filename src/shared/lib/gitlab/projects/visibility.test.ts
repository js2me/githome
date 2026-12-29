import { expect, it } from 'vitest';
import {
  archiveFilter,
  setShowArchivedProjects,
  visibleProject,
} from './visibility';

it('hides archived projects by default, including cached results', () => {
  expect(archiveFilter()).toEqual({ archived: false });
  expect(
    [{ archived: true }, { archived: false }, {}].filter(visibleProject),
  ).toHaveLength(2);
  setShowArchivedProjects(true);
  expect(archiveFilter()).toEqual({});
  expect(visibleProject({ archived: true })).toBe(true);
  setShowArchivedProjects(false);
});
