import { describe, expect, it } from 'vitest';
import { filterGroupEntries } from './group-search';

const root = { id: 1, name: 'Team', full_path: 'team' };
const api = { id: 2, name: 'API', full_path: 'team/api' };
const packageProject = (path: string, id: number) => ({
  id,
  name: 'Billing',
  path_with_namespace: path,
  web_url: `https://git.example.org/${path}`,
});
const immediate = {
  group: root,
  subgroups: [api],
  projects: [packageProject('team/billing', 2)],
};
describe('search within a GitLab group', () => {
  it('shows local matches before fetching subgroups and deduplicates per resource type', () => {
    const results = filterGroupEntries(
      immediate,
      {
        subgroups: [api],
        projects: [
          ...immediate.projects,
          packageProject('team/api/billing', 4),
        ],
      },
      'i',
    );
    expect(results.map((row) => row.path)).toEqual([
      'team/api',
      'team/billing',
      'team/api/billing',
    ]);
  });
  it('matches a partial nested path without leaking matches from unrelated namespaces', () => {
    const items = [
      packageProject('team/api/billing', 3),
      packageProject('team-one/api/billing', 4),
      packageProject('team/reports/billing', 5),
    ];
    for (const search of ['api/bill', '/Team/API/Billing/']) {
      const rows = filterGroupEntries(
        immediate,
        { subgroups: [], projects: items },
        search,
      );
      expect(rows.map((r) => r.path)).toEqual(['team/api/billing']);
    }
  });
  it('filters archives consistently with the tree', () => {
    expect(
      filterGroupEntries(
        immediate,
        {
          subgroups: [],
          projects: [
            { ...packageProject('team/archived', 99), archived: true },
          ],
        },
        'archived',
      ),
    ).toEqual([]);
  });
});
