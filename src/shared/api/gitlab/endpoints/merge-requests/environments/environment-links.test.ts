import { describe, expect, it } from 'vitest';
import {
  environmentActionTarget,
  httpLink,
  pipelineProjectPath,
} from './environment-links';

const instance = 'https://gitlab.example/installation';

describe('links returned by the GitLab environments widget', () => {
  it('resolves actions for a fork on the configured GitLab installation', () => {
    expect(
      environmentActionTarget(
        instance,
        '/installation/group/fork/-/jobs/42/play',
        'play',
      ),
    ).toEqual({ project: 'group/fork', id: 42 });
    expect(
      pipelineProjectPath(instance, `${instance}/group/fork/-/pipelines/51`),
    ).toBe('group/fork');
  });

  it('does not translate external URLs or outside paths into API actions', () => {
    for (const href of [
      'https://external.example/installation/group/fork/-/environments/7/stop',
      '/group/fork/-/environments/7/stop',
      '/installation/group/fork/-/environments/7',
    ]) {
      expect(environmentActionTarget(instance, href, 'stop')).toBeUndefined();
    }
  });

  it('allows external apps without accepting other URL schemes', () => {
    expect(httpLink('https://preview.example/app', instance)).toBe(
      'https://preview.example/app',
    );
    expect(httpLink('javascript:alert(1)', instance)).toBeUndefined();
  });
});
