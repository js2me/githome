import { expect, it } from 'vitest';
import { reserveRepositoryImage } from './dimensions';

const account = {
  id: 'one',
  gitlabUrl: 'https://gitlab.example',
  credentialsRevision: 'rev',
  gitToken: 'test-token',
};

function reserve(
  path: string,
  attrs: Record<string, string> = {},
  connection = account,
  project = 12,
  ref = 'main',
  style: Record<string, string> = {},
) {
  const node = Object.assign(new EventTarget(), {
    naturalWidth: 600,
    naturalHeight: 300,
    style,
    getAttribute: (name: string) => attrs[name] ?? null,
    hasAttribute: (name: string) => name in attrs,
    removeAttribute(name: string) {
      if (name === 'style') this.style = {};
    },
    setAttribute(name: string, value: string) {
      if (name === 'style') this.style = { cssText: value };
    },
  });
  const controller = new AbortController();
  const request = reserveRepositoryImage(
    node as unknown as HTMLImageElement,
    connection,
    project,
    ref,
    path,
    controller.signal,
  );
  return {
    node,
    controller,
    request,
    load() {
      request.observe();
      node.dispatchEvent(new Event('load'));
    },
  };
}

it('reserves only for the same project, revision, image path and authenticated account', () => {
  const path = 'session/id.png';
  reserve(path).load();
  expect(reserve(path).node.style).toMatchObject({
    width: '600px',
    aspectRatio: '600 / 300',
  });
  for (const item of [
    reserve('other/id.png'),
    reserve(path, {}, account, 13),
    reserve(path, {}, account, 12, 'dev'),
    reserve(path, {}, { ...account, credentialsRevision: 'next' }),
    reserve(path, {}, { ...account, id: 'other' }),
    reserve(path, {}, { ...account, gitlabUrl: 'https://other.example' }),
  ])
    expect(item.node.style).toEqual({});
});

it('preserves markup dimensions, restores inline styles and learns updates on the same branch', () => {
  const path = 'session/cover.png';
  reserve(path).load();
  const width = reserve(path, { width: '70%' });
  expect(width.node.style.width).toBeUndefined();
  expect(width.node.style.aspectRatio).toBe('600 / 300');
  const height = reserve(path, { height: '120' });
  expect(height.node.style.width).toBe('240px');
  const inlineHeight = reserve(path, { height: '120' }, account, 12, 'main', {
    height: '80px',
  });
  expect(inlineHeight.node.style.width).toBe('160px');
  const both = reserve(path, {
    width: '30',
    height: '20',
    style: 'opacity:.9',
  });
  expect(both.node.style.width).toBeUndefined();
  expect(both.node.style.aspectRatio).toBeUndefined();
  both.node.naturalWidth = 400;
  both.load();
  expect(both.node.style).toEqual({ cssText: 'opacity:.9' });
  expect(reserve(path).node.style.width).toBe('400px');
});

it('clears reserved space on network and decoding failures and ignores late loads after cancellation', () => {
  const path = 'session/avatar.png';
  reserve(path).load();
  const pending = reserve(path);
  pending.request.observe();
  pending.controller.abort();
  expect(pending.node.style).toEqual({});
  pending.node.naturalWidth = 900;
  pending.node.dispatchEvent(new Event('load'));
  const broken = reserve(path);
  expect(broken.node.style.width).toBe('600px');
  broken.request.observe();
  broken.node.dispatchEvent(new Event('error'));
  expect(broken.node.style).toEqual({});
  expect(reserve(path).node.style).toEqual({});
  reserve(path).load();
  const rejected = reserve(path);
  rejected.request.failed();
  expect(rejected.node.style).toEqual({});
  expect(reserve(path).node.style).toEqual({});
});

it('bounds the in-memory dimension cache', () => {
  for (let index = 0; index <= 256; index++)
    reserve(`files/image-${index}.png`).load();
  expect(reserve('files/image-0.png').node.style).toEqual({});
  expect(reserve('files/image-256.png').node.style.width).toBe('600px');
});
