import { describe, expect, it } from 'vitest';
import {
  appLink,
  gitlabOrigin,
  gitlabLinkKind,
  navigationRules,
  permissionPattern,
} from '../links.js';

const origin = 'https://gitlab.example.com';
const mr = `${origin}/group/subgroup/project/-/merge_requests/155/diffs?left=1&right=2#note_4`;

describe('GitHome Chrome links', () => {
  it('accepts only HTTPS GitLab origins and asks Chrome for that host alone', () => {
    expect(gitlabOrigin(' gitlab.example.com ')).toBe(origin);
    expect(gitlabOrigin('https://gitlab.example.com:8443/')).toBe(`${origin}:8443`);
    expect(permissionPattern(`${origin}:8443`)).toBe('https://gitlab.example.com/*');
    expect(gitlabOrigin('http://gitlab.example.com')).toBeNull();
    expect(gitlabOrigin('https://gitlab.example.com/group')).toBeNull();
    expect(gitlabOrigin('https://user@gitlab.example.com')).toBeNull();
  });

  it('uses the desktop protocol directly in automatic mode', () => {
    const bridge = 'chrome-extension://fixture/open.html';
    const automatic = navigationRules(origin, true, bridge).addRules[0];
    const manual = navigationRules(origin, false, bridge).addRules[0];
    expect(automatic?.action.redirect.regexSubstitution).toBe('githome://open-mr?raw=\\0');
    expect(manual?.action.redirect.regexSubstitution).toBe(`${bridge}?url=\\0`);
    expect(navigationRules(null, true, bridge).addRules).toEqual([]);
  });

  it('only matches MR navigations on the configured origin and preserves the link', () => {
    const rule = new RegExp(navigationRules(origin, true, '').addRules[0]!.condition.regexFilter);
    expect(rule.test(mr)).toBe(true);
    expect(gitlabLinkKind(mr, origin)).toBe('open-mr');
    for (const url of [
      mr.replace(origin, `${origin}.example.org`),
      mr.replace('merge_requests', 'issues'),
      mr.replace('/155/', '/0/'),
      `${origin}/-/merge_requests/155`,
    ]) {
      expect(rule.test(url)).toBe(false);
      expect(gitlabLinkKind(url, origin)).toBeNull();
    }
    expect(new URL(appLink(mr, 'open-mr')).searchParams.get('url')).toBe(mr);
  });

  it('recognizes a project MR list in both modes', () => {
    const bridge = 'chrome-extension://fixture/open.html';
    const path = `${origin}/group/subgroup/project/-/merge_requests`;
    const url = `${path}?sort=updated_desc&state=opened&assignee_username%5B%5D=alice&first_page_size=20`;
    const group = `${origin}/groups/group/subgroup/-/merge_requests`;
    for (const auto of [true, false]) {
      const { addRules } = navigationRules(origin, auto, bridge);
      const rule = addRules.find(({ id }) => id === 6)!;
      const allow = addRules.find(({ action }) => action.type === 'allow')!;
      const filter = new RegExp(rule.condition.regexFilter);
      expect(filter.test(url)).toBe(true);
      expect(filter.test(`${path}/`)).toBe(true);
      expect(filter.test(`${path}/new`)).toBe(false);
      expect(filter.test(`${path}/42`)).toBe(false);
      expect(allow.priority).toBeGreaterThan(rule.priority);
      expect(new RegExp(allow.condition.regexFilter).test(group)).toBe(true);
      expect(new RegExp(allow.condition.regexFilter).test(url)).toBe(false);
    }
    expect(gitlabLinkKind(group, origin)).toBeNull();
    expect(gitlabLinkKind(url, origin)).toBe('open-mr');
    expect(new URL(appLink(url, 'open-mr')).searchParams.get('url')).toBe(url);
  });

  it('opens individual pipelines directly or through the manual page', () => {
    const pipeline = `${origin}/group/sub/project/-/pipelines/987?ref=main#jobs`;
    const bridge = 'chrome-extension://fixture/open.html';
    const automatic = navigationRules(origin, true, bridge);
    const manual = navigationRules(origin, false, bridge);
    const rule = automatic.addRules[1]!;
    const filter = new RegExp(rule.condition.regexFilter);
    expect(automatic.removeRuleIds).toEqual([1, 2, 3, 4, 5, 6, 7]);
    expect(rule.action.redirect.regexSubstitution).toBe('githome://open-pipeline?raw=\\0');
    expect(manual.addRules[1]?.action.redirect.regexSubstitution).toBe(`${bridge}?url=\\0`);
    expect(filter.test(pipeline)).toBe(true);
    expect(gitlabLinkKind(pipeline, origin)).toBe('open-pipeline');
    expect(new URL(appLink(pipeline, 'open-pipeline')).searchParams.get('url')).toBe(pipeline);
    for (const url of [pipeline.replace('/987', '/0'), pipeline.replace(origin, `${origin}.example.org`), mr]) {
      expect(filter.test(url)).toBe(false);
    }
  });

  it('opens the project pipelines list from the address bar in either mode', () => {
    const host = 'https://gitlab.corp.mail.ru';
    const list = `${host}/oneui/frontend/observability/-/pipelines`;
    for (const auto of [true, false]) {
      const rule = navigationRules(host, auto, '').addRules.find(({ id }) => id === 2)!;
      const filter = new RegExp(rule.condition.regexFilter);
      for (const url of [list, `${list}/?ref=main&status=running`]) {
        expect(filter.test(url)).toBe(true);
        expect(gitlabLinkKind(url, host)).toBe('open-pipeline');
      }
      for (const url of [`${list}/new`, `${host}/project/-/pipelines`]) {
        expect(filter.test(url)).toBe(false);
        expect(gitlabLinkKind(url, host)).toBeNull();
      }
    }
  });

  it('opens repository files with slash-separated refs in either mode', () => {
    const blob = `${origin}/oneui/frontend/one-web/-/blob/draft/vk-one-shell/src/globals/app/loading/local-mf-apps.ts?ref_type=heads#L42`;
    const bridge = 'chrome-extension://fixture/open.html';
    const rule = navigationRules(origin, true, bridge).addRules.find(({ id }) => id === 3)!;
    const manual = navigationRules(origin, false, bridge).addRules.find(({ id }) => id === 3)!;
    const filter = new RegExp(rule.condition.regexFilter);
    expect(rule.action.redirect.regexSubstitution).toBe('githome://open-file?raw=\\0');
    expect(manual.action.redirect.regexSubstitution).toBe(`${bridge}?url=\\0`);
    for (const link of [blob, blob.replace('draft/vk-one-shell', 'draft%2Fvk-one-shell')]) {
      expect(filter.test(link)).toBe(true);
      expect(gitlabLinkKind(link, origin)).toBe('open-file');
      expect(new URL(appLink(link, 'open-file')).searchParams.get('url')).toBe(link);
    }
    for (const link of [
      blob.replace(origin, `${origin}.invalid`),
      blob.replace('/blob/', '/tree/'),
      `${origin}/group/project/-/blob/main`,
    ]) {
      expect(filter.test(link)).toBe(false);
      expect(gitlabLinkKind(link, origin)).toBeNull();
    }
  });

  it('keeps the Chrome regex compact and validates the full SHA length in GitHome', () => {
    const prefix = `${origin}/group/project/-/commit/`;
    for (const auto of [true, false]) {
      const rule = navigationRules(origin, auto, '').addRules.find(({ id }) => id === 5)!;
      expect(rule.condition.regexFilter).not.toContain('{7,64}');
      const filter = new RegExp(rule.condition.regexFilter);
      expect(filter.test(prefix + 'a'.repeat(6))).toBe(false);
      for (const size of [7, 40, 64]) {
        const url = prefix + 'a'.repeat(size);
        expect(filter.test(url)).toBe(true);
        expect(gitlabLinkKind(url, origin)).toBe('open-commit');
      }
    }
    expect(gitlabLinkKind(prefix + 'a'.repeat(65), origin)).toBeNull();
  });

  it('opens a commit on the configured GitLab in either redirect mode', () => {
    const url = 'https://gitlab.corp.mail.ru/oneui/frontend/microfrontends/global-search/-/commit/6cbd28c87b097daaf3653f776d7ffe77d4a8628a';
    const host = new URL(url).origin;
    const bridge = 'chrome-extension://fixture/open.html';
    const automatic = navigationRules(host, true, bridge).addRules.find(({ id }) => id === 5)!;
    const manual = navigationRules(host, false, bridge).addRules.find(({ id }) => id === 5)!;
    const filter = new RegExp(automatic.condition.regexFilter);
    expect(automatic.action.redirect.regexSubstitution).toBe('githome://open-commit?raw=\\0');
    expect(manual.action.redirect.regexSubstitution).toBe(`${bridge}?url=\\0`);
    for (const link of [url, url + '/?from=main#diff', url.replace(/[^/]+$/, 'ABCDEF1')]) {
      expect(filter.test(link)).toBe(true);
      expect(gitlabLinkKind(link, host)).toBe('open-commit');
      expect(new URL(appLink(link, 'open-commit')).searchParams.get('url')).toBe(link);
    }
    for (const link of [
      url.replace(host, origin),
      url.replace('/commit/', '/commits/'),
      url.replace(/[^/]+$/, 'main'),
      url + '/diff',
    ]) {
      expect(filter.test(link)).toBe(false);
      expect(gitlabLinkKind(link, host)).toBeNull();
    }
  });

  it('opens environment history in either redirect mode', () => {
    const url = `${origin}/group/sub/project/-/environments/462497?tab=deployment-history`;
    const bridge = 'chrome-extension://fixture/open.html';
    const automatic = navigationRules(origin, true, bridge).addRules.find(({ id }) => id === 4)!;
    const manual = navigationRules(origin, false, bridge).addRules.find(({ id }) => id === 4)!;
    const filter = new RegExp(automatic.condition.regexFilter);
    expect(filter.test(url)).toBe(true);
    expect(gitlabLinkKind(url, origin)).toBe('open-environment');
    expect(automatic.action.redirect.regexSubstitution).toBe('githome://open-environment?raw=\\0');
    expect(manual.action.redirect.regexSubstitution).toBe(`${bridge}?url=\\0`);
    expect(new URL(appLink(url, 'open-environment')).searchParams.get('url')).toBe(url);
    for (const collection of [url.replace('/462497', ''), url.replace('/462497', '/folders/feature')]) {
      expect(filter.test(collection)).toBe(true);
      expect(gitlabLinkKind(collection, origin)).toBe('open-environment');
    }
    for (const invalid of [url.replace('/462497', '/462497/stop'), url.replace(origin, `${origin}.invalid`)]) {
      expect(filter.test(invalid)).toBe(false);
      expect(gitlabLinkKind(invalid, origin)).toBeNull();
    }
  });
});
