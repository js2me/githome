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

  it('extracts the pushed image from timestamped GitLab Runner output', () => {
    const image = 'registry.example.org/team/frontend/manager:feat-39518506';
    const trace = [
      '2026-12-09T08:57:17.339391Z 00O Using Docker executor with image registry.example.org/ci/podman:stable ...',
      `2026-12-09T09:09:44.087102Z 01O Successfully tagged ${image}`,
      `2026-12-09T09:09:44.101508Z 01O Pushing image ${image}`,
      '2026-12-09T09:09:44.243408Z 01O The push refers to repository [registry.example.org/team/frontend/manager]',
    ].join('\n');

    expect(findPushedImage(formatJobTrace(trace))).toBe(image);
  });

  it('accepts GitLab continuation lines with ANSI-colored stderr output', () => {
    const image = 'registry.example.org/team/service:latest';

    expect(
      findPushedImage(
        formatJobTrace(
          `2026-12-09T09:09:44.101508Z 01E+\x1b[32mPushing image ${image}\x1b[0m\r\n`,
        ),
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
          '2026-12-09T09:09:44.101508Z 01O $ echo Pushing image team/service:latest',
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
