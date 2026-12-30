import assert from 'node:assert/strict';
import { checkGroup } from '../session.mjs';
const policy = {
  allowed_to_push: [{ access_level: 40 }],
  allowed_to_merge: [{ access_level: 40 }],
  allow_force_push: false,
  developer_can_initial_push: false,
  code_owner_approval_required: true,
};
const group = {
  id: 8,
  name: 'Platform',
  path: 'platform',
  full_path: 'platform',
  parent_id: null,
  visibility: 'private',
  description: 'Team workspace',
  default_branch: null,
  default_branch_protection_defaults: policy,
  project_creation_level: 'maintainer',
  subgroup_creation_level: 'owner',
  share_with_group_lock: true,
  emails_enabled: true,
  show_diff_preview_in_email: false,
  require_two_factor_authentication: false,
  require_two_factor_authentication_from_ancestor: false,
  two_factor_grace_period: 48,
  enabled_git_access_protocol: 'all',
  membership_lock: true,
  prevent_sharing_groups_outside_hierarchy: true,
  wiki_access_level: 'enabled',
  shared_runners_setting: 'enabled',
  require_sha_for_merge: false,
  lock_require_sha_for_merge: false,
};

await checkGroup(
  { group, prefix: 'policy' },
  async ({
    state,
    strings,
    page,
    writes,
    dialog,
    prompt,
    submit,
    click,
    visible,
    gone,
    message,
    section,
    screen,
    accept,
    open,
    close,
    fits,
  }) => {
    const input = (name) => dialog + ' [name=' + name + ']';
    const fill = (name, text) => page.locator(input(name)).fill(text);
    await open();
    await section('branchDefaults');
    await visible(input('allowed_to_merge'));
    await fill('default_branch', 'release/main');
    await page.select(input('allowed_to_merge'), '30');
    await click(input('developer_can_initial_push'));
    await screen('defaults');
    await section('access');
    await page.select(input('enabled_git_access_protocol'), 'ssh');
    await page.select(input('subgroup_creation_level'), 'maintainer');
    await page.select(input('project_creation_level'), 'developer');
    await click(input('share_with_group_lock'));
    await click(input('require_two_factor_authentication'));
    await fill('two_factor_grace_period', '-2');
    await click(submit);
    await visible(dialog + ' footer [role=alert]');
    assert.match(
      await message(dialog + ' footer'),
      new RegExp(strings['groupPolicy.invalidGrace'].slice(0, 8)),
    );
    await fill('two_factor_grace_period', '24');
    await gone(dialog + ' footer [role=alert]');
    await page.select(input('wiki_access_level'), 'private');
    await screen('access');
    await section('automation');
    await page.select(input('shared_runners_setting'), 'disabled_and_overridable');
    await section('merge');
    await click(input('require_sha_for_merge'));
    await click(submit);
    await visible(prompt);
    const warning = await message(prompt);
    for (const phrase of [
      '48 → 24',
      'SSH + HTTPS → SSH',
      'release/main',
      strings['management.share_with_group_lock'],
      strings['management.createProjects'],
      strings['management.createSubgroups'],
      strings['groupPolicy.defaultsHint'],
    ])
      assert.ok(warning.includes(phrase), phrase);
    await screen('confirm');
    await page.keyboard.press('Escape');
    await gone(prompt);
    assert.deepEqual(writes, []);
    group.require_two_factor_authentication_from_ancestor = true;
    await click(submit);
    await accept();
    await visible(dialog + ' footer [role=alert]');
    assert.deepEqual(writes, []);
    group.require_two_factor_authentication_from_ancestor = false;
    state.allowed = false;
    await click(submit);
    await accept();
    await visible(dialog + ' footer [role=alert]');
    assert.deepEqual(writes, []);
    state.allowed = true;
    await click(submit);
    await accept();
    await visible(dialog + ' [role=status]');
    assert.deepEqual(writes, [
      [
        'PUT',
        '/groups/8',
        {
          default_branch: 'release/main',
          default_branch_protection_defaults: {
            ...policy,
            allowed_to_merge: [{ access_level: 30 }],
            developer_can_initial_push: true,
          },
          enabled_git_access_protocol: 'ssh',
          project_creation_level: 'developer',
          subgroup_creation_level: 'maintainer',
          share_with_group_lock: false,
          wiki_access_level: 'private',
          require_two_factor_authentication: true,
          two_factor_grace_period: 24,
          shared_runners_setting: 'disabled_and_overridable',
          require_sha_for_merge: true,
        },
      ],
    ]);
    await close();
    console.log(
      '✓ Group branch defaults, policy preview, inherited two-factor settings, rights and partial updates',
    );
    await page.setViewport({ width: 320, height: 650 });
    await open();
    await section('branchDefaults');
    await fits();
    await screen('mobile');
    await section('access');
    await fits();
    await screen('mobile-access');
    await click(input('membership_lock'));
    await click(submit);
    await visible(prompt);
    await fits();
    await screen('mobile-confirm');
    state.skip = true;
    await accept();
    await visible(dialog + ' .resource-body [role=alert]');
    assert.ok((await message(dialog)).includes(strings['groupPolicy.verify']));
    assert.equal(
      await message('[data-settings-unconfirmed] li'),
      strings['groupPolicy.membership_lock'],
    );
    assert.equal(writes.length, 2);
    await close();
    group.default_branch_protection_defaults = { ...policy, allowed_to_push: [{ group_id: 222 }] };
    await open();
    await section('branchDefaults');
    assert.equal(await page.$(input('allowed_to_push')), null);
    assert.ok((await message(dialog)).includes(strings['groupPolicy.unknown']));
    await close();

    console.log(
      '✓ Group settings at 320px, invisible server rejection, complex branch grants protected',
    );
  },
);
