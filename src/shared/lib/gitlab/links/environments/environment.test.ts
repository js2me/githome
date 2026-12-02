import { describe, expect, it } from 'vitest';
import {
  parseEnvironmentLocation,
  parseEnvironmentsLocation,
} from './environment';

const url =
  'https://gitlab.corp.mail.ru/oneui/frontend/cicd-templates/-/environments/462497?tab=deployment-history';

describe('GitLab environment links', () => {
  it('extracts a nested project and environment ID', () => {
    expect(parseEnvironmentLocation(url)).toEqual({
      origin: 'https://gitlab.corp.mail.ru',
      path: '/oneui/frontend/cicd-templates',
      id: 462497,
    });
  });

  it.each([
    url.replace('/462497?', '?'),
    url.replace('/462497?', '/462497/stop?'),
    url.replace('462497', '0'),
    url.replace('462497', '9007199254740992'),
    url.replace('oneui/frontend/cicd-templates', 'project'),
    url.replace('https://', 'https://user@'),
  ])('rejects %s', (input) => {
    expect(parseEnvironmentLocation(input)).toBeUndefined();
  });
});

it('opens the separate list and preserves scope, search and folder', () => {
  const base =
    'https://gitlab.corp.mail.ru/oneui/frontend/microfrontends/nova-paas/-/environments';
  expect(
    parseEnvironmentsLocation(`${base}?scope=stopped&page=2&search=dev`),
  ).toEqual({
    origin: 'https://gitlab.corp.mail.ru',
    path: '/oneui/frontend/microfrontends/nova-paas',
    scope: 'stopped',
    page: '2',
    search: 'dev',
    folder: null,
  });
  expect(parseEnvironmentsLocation(`${base}/folders/storybook`)?.folder).toBe(
    'storybook',
  );
  expect(parseEnvironmentsLocation(`${base}/folders/%2F`)).toBeUndefined();
  expect(parseEnvironmentsLocation(`${base}/462497`)).toBeUndefined();
});
