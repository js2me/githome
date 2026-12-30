import { expect, it } from 'vitest';
import { cloneAddresses } from './clone-addresses';

const project = {
  id: 7,
  name: 'App',
  path_with_namespace: 'team/sub/app',
  web_url: 'https://git.example/base/team/sub/app',
};
it.each([
  ['HTTPS', 'https://git.example/base/team/sub/app.git'],
  ['HTTPS', 'https://git.example:8443/team/sub/app.git'],
  ['HTTP', 'http://git.example:8080/team/sub/app.git'],
  ['SSH', 'git@git.example:team/sub/app.git'],
  ['SSH', 'ssh://git@ssh.example:2222/team/sub/app.git'],
  ['SSH', 'ssh://service-user@ssh.example:2222/prefix/team/sub/app.git'],
  ['SSH', 'ssh://git@[2001:db8::1]:2222/team/sub/app.git'],
  ['SSH', 'git@[2001:db8::1]:team/sub/app.git'],
])(
  'copies advertised %s URLs and quotes the complete argument %s',
  (protocol, address) => {
    const key = protocol === 'SSH' ? 'ssh_url_to_repo' : 'http_url_to_repo';
    expect(cloneAddresses({ ...project, [key]: address })).toEqual([
      { protocol, address, command: `git clone -- "${address}"` },
    ]);
  },
);
it('does not invent a clone URL for an unavailable protocol', () => {
  expect(cloneAddresses(project)).toEqual([]);
  const http_url_to_repo = 'https://git.example/team/sub/app.git';
  expect(
    cloneAddresses({
      ...project,
      http_url_to_repo,
      repository_access_level: 'disabled',
    }),
  ).toEqual([]);
  expect(
    cloneAddresses({
      ...project,
      http_url_to_repo,
      marked_for_deletion_on: '2026-12-30',
    }),
  ).toEqual([]);
});
it.each([
  'https://token@git.example/team/sub/app.git',
  'https://user:token@git.example/team/sub/app.git',
  'ssh://user:token@host/team/sub/app.git',
  'https://git.example/team/sub/app.git?key=secret',
  'https://git.example/team/sub/app.git#fragment',
  'git@host:team/sub/app.git\nother.git',
  'https://git.example/base/../team/sub/app.git',
  'https://git.example/eval;foo/team/sub/app.git',
  'https://git.example/$(echo)/team/sub/app.git',
  'https://git.example/%2e%2e/team/sub/app.git',
  'ssh://git@-options/team/sub/app.git',
  'git@host:another/sub/app.git',
  'git://host/team/sub/app.git',
  'file:///tmp/team/sub/app.git',
  'ext::command/team/sub/app.git',
  '--upload-pack=bad',
])(
  'rejects credential-bearing, malformed and unrelated clone URLs %s',
  (address) => {
    expect(
      cloneAddresses({
        ...project,
        http_url_to_repo: address,
        ssh_url_to_repo: address,
      }),
    ).toEqual([]);
  },
);
