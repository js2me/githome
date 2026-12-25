import { createComponent } from 'solid-js';
import { renderToString } from 'solid-js/web';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { setLanguage } from '@/shared/lib/i18n';
import { DiffThreadVersionHint } from './diff-thread-version-hint';

const props = {
  authorName: 'Actual Author',
  versionNumber: 3,
  changedAt: '2026-10-12T03:00:00Z',
  href: '/example/merge-requests/1?version=876',
};

afterEach(() => {
  vi.useRealTimers();
  setLanguage('en');
});

describe('diff thread version hint', () => {
  it.each([
    ['en', 'changed this line in', 'version 3 of the diff', '19 hours ago'],
    ['ru', 'изменил(а) эту строку в', 'версии 3 диффа', '19 часов назад'],
    ['fr', 'a modifié cette ligne', 'version 3 du diff', 'il y a 19 heures'],
    ['zh-CN', '修改了此行', '差异的第 3 版', '19小时前'],
  ])(
    'renders actual metadata and a version link in %s',
    (lang, action, version, time) => {
      vi.useFakeTimers();
      vi.setSystemTime(new Date('2026-10-12T22:00:00Z'));
      setLanguage(lang);
      const html = renderToString(() =>
        createComponent(DiffThreadVersionHint, props),
      );

      expect(html).toContain(props.authorName);
      expect(html).toContain(action);
      expect(html).toContain(`href="${props.href}"`);
      expect(html).toContain(`>${version}</a>`);
      expect(html).toContain(`datetime="${props.changedAt}"`);
      expect(html).toContain(`>${time}</time>`);
    },
  );

  it('describes a file change without claiming that it changed a line', () => {
    const html = renderToString(() =>
      createComponent(DiffThreadVersionHint, { ...props, target: 'file' }),
    );
    expect(html).toContain('changed this file in');
    expect(html).not.toContain('changed this line in');
  });

  it('shows the known version as text when GitLab did not link it', () => {
    const html = renderToString(() =>
      createComponent(DiffThreadVersionHint, { ...props, href: undefined }),
    );
    expect(html).toContain('version 3 of the diff');
    expect(html).not.toContain('<a ');
  });

  it('does not imply a version change when the time is invalid', () => {
    const html = renderToString(() =>
      createComponent(DiffThreadVersionHint, {
        ...props,
        changedAt: 'unknown',
      }),
    );
    expect(html).toBe('');
  });
});
