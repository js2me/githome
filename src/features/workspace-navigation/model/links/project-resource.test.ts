import { describe, expect, it, vi } from 'vitest';
import type { Workspace } from '../workspace';
import { projectResourceLinks } from './project-resource';

const scope = {
  projectId: 7,
  projectPath: 'group/project',
  connection: { id: 'gitlab-2', gitlabUrl: 'https://gitlab.example/prefix' },
};

describe('links in GitLab deployment history', () => {
  it('keeps direct targets on the current GitLab account and routes cross-project links internally', () => {
    const resource = vi.fn();
    const pipelines = vi.fn();
    const files = vi.fn();
    const workspace = {
      routes: {
        projectResource: { createUrl: resource },
        pipelines: { createUrl: pipelines },
        files: { createUrl: files },
      },
    } as unknown as Workspace;
    const links = projectResourceLinks(workspace, scope);

    links.job({
      id: 123,
      name: 'deploy',
      web_path: '/prefix/group/ci/-/jobs/123',
    });
    expect(resource).toHaveBeenLastCalledWith(
      { projectId: 7, resource: 'job', value: 123 },
      { account: 'gitlab-2', remote: 'group/ci' },
      { mergeQuery: false },
    );

    links.commit('abcdabcd', '/prefix/group/project/-/commit/abcdabcd');
    expect(resource).toHaveBeenLastCalledWith(
      { projectId: 7, resource: 'commit', value: 'abcdabcd' },
      { account: 'gitlab-2', remote: undefined },
      { mergeQuery: false },
    );
    expect(
      links.commitFiles('abcdabcd', '/prefix/group/project/-/commit/abcdabcd'),
    ).toBe('/repository/7/files?account=gitlab-2&commit=abcdabcd');

    links.commitFiles('abcdabcd', '/prefix/group/ci/-/commit/abcdabcd');
    expect(resource).toHaveBeenLastCalledWith(
      { projectId: 7, resource: 'commit', value: 'abcdabcd' },
      { account: 'gitlab-2', remote: 'group/ci', view: 'files' },
      { mergeQuery: false },
    );

    links.branch('refs/merge-requests/12/head');
    expect(files).toHaveBeenLastCalledWith(
      { projectId: 7 },
      { account: 'gitlab-2', branch: 'refs/merge-requests/12/head' },
      { mergeQuery: false },
    );

    links.pipeline({ id: 23, web_url: '/prefix/group/ci/-/pipelines/23' });
    expect(resource).toHaveBeenLastCalledWith(
      { projectId: 7, resource: 'pipeline', value: 23 },
      { account: 'gitlab-2', remote: 'group/ci' },
      { mergeQuery: false },
    );
    expect(pipelines).not.toHaveBeenCalled();
  });
});
