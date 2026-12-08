import { describe, expect, it } from 'vitest';
import { formatJobTrace } from '../format-job-trace';
import { findPushedImage } from './pushed-image';

describe('findPushedImage', () => {
  it('extracts the full reference from a colored GitLab job log', () => {
    const image =
      'registry.example.org/group/frontend/microfrontends/manager/manager:feat-front-manager-ec9ee0a3';

    expect(
      findPushedImage(
        formatJobTrace(
          `Successfully tagged ${image}\r\n\x1b[32mPushing image ${image}\x1b[0m\r\nGetting image source signatures`,
        ),
      ),
    ).toBe(image);
  });

  it('chooses the last valid push and strips the optional transport prefix', () => {
    const image = 'registry.example.org:5000/team/service:release-2';

    expect(
      findPushedImage(
        `Pushing image team/service:release-1\n  PUSHING IMAGE docker://${image}\nPushing image https://example.org/not-an-image`,
      ),
    ).toBe(image);
  });

  it('supports BuildKit push lines and keeps the digest', () => {
    const image = `registry.example.org/team/service:latest@sha256:${'a'.repeat(64)}`;

    expect(
      findPushedImage(`#15 0.7 pushing manifest for ${image} 0.1s done`),
    ).toBe(image);
  });

  it('ignores echoed commands, local tags and ambiguous push output', () => {
    expect(
      findPushedImage(
        [
          '$ echo Pushing image team/service:latest',
          'Successfully tagged team/service:latest',
          'The push refers to repository [team/service]',
          'Pushing image',
          'Pushing image failed',
          'Pushing image failed with an error',
        ].join('\n'),
      ),
    ).toBeUndefined();
  });
});
