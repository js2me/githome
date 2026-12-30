/**
 * Headless smoke check for Suspense navigation + GitlabAvatar sibling lists
 * (mobx-view-model integration; no real GitLab needed).
 *
 * Run against the dev server (`pnpm dev`, port 1420) or the desktop renderer
 * (`pnpm build:app && pnpm preview`, set BASE=http://localhost:4173).
 * Usage:  node scripts/browser-check.mjs
 * Env:    BASE=http://localhost:1420  CHROME_PATH=/usr/bin/google-chrome
 *         GITHOME_SCREENSHOTS=/existing/folder captures the workspace with mock data
 *         GITHOME_PIPELINE_ENVIRONMENTS=1 runs only the MR environments and deployment history check
 *         GITHOME_PIPELINE_PARITY=1 runs only the GitLab pipeline parity check
 *         GITHOME_PIPELINE_KEYBOARD=1 runs only the pipeline list keyboard check
 *         GITHOME_JOB_TRACE=1 runs only the pipeline dialog and job trace checks
 *         GITHOME_JOB_DISCUSSION=1 runs only the AI job log check
 *         GITHOME_NAVIGATION=1 checks cross-file definition previews
 *         GITHOME_DIFF_SEARCH=1 runs only the diff search checks
 *         GITHOME_OFFLINE=1 checks offline MR reload, reconnect and proxy outages during a push
 *         GITHOME_PALETTE=1 checks keyboard navigation, search and GitLab links
 *         GITHOME_REVIEW_UPDATE=1 checks scroll preservation on an MR revision update
 *         GITHOME_FILES=1 runs only the file toolbar, tree and search checks
 *         GITHOME_REVIEW_CARD=1 runs only the responsive review card checks
 *         GITHOME_AUTO_REVIEW_COMMENTS=1 runs only the comment/viewed-state checks
 *         GITHOME_HOME_KEYBOARD=1 runs only the dashboard keyboard, merge-readiness and activity checks
 *         GITHOME_GROUP_TREE=1 runs only the group tree checks
 *         GITHOME_REPOSITORY_OVERVIEW=1 runs only the repository overview checks
 *         GITHOME_MR_LIST_REACTIONS=1 runs only the merge request list reaction checks
 *         GITHOME_MERGE_DIALOG=1 runs only the merge dialog checks
 *         GITHOME_MR_METADATA=1 runs only the reviewer and label picker checks
 *
 * How it works: injects a fake connection into localStorage
 * (`githome:connections` -> gitlab.mock) and intercepts all
 * `/git-proxy/gitlab.mock/*` requests with mock JSON (projects, readme,
 * merge requests by the current user and five other authors).
 *
 * Checks:
 * - home -> project (lazy page under Suspense) -> Merge requests -> back -> forward
 * - move keyboard focus between dashboard merge requests and projects
 * - breadcrumbs open nested groups and link from an MR to its repository's MR list
 * - move by visible group tree rows and expand or collapse subgroups using arrows
 * - exactly one visible avatar per author on every MR-list mount
 * - the «Мои» filter includes the user's open, merged and closed MRs and supports search
 * - review badges reflect approval and discussion states on desktop and mobile
 * - long MR titles wrap beside their numbers without overflowing
 * - full-width and capped pages resize without overflowing on mobile
 * - open multiple MR tabs across repositories, switch between them, and close one
 * - open another tab's repository and close other tabs using the context menu
 * - open the sticky workspace picker by pointer and keyboard without shifting the page
 * - scroll and select files in a 255-file merge request
 * - reveal a nested file in Files, find text in it, and return to the originating MR
 * - retain TSX token colors on changed words and newly added lines in small and large MRs
 * - compare PNG and JPEG revisions and open either side in the zoom viewer
 * - submit a file-level comment and render the new thread on the file
 * - show current and historical file context in Discussion and reply to a thread
 * - mark changed rows as viewed without hiding the diff, then restore the stack on reopen
 * - restore reviewed files from one plain MR note and reset only changed diffs
 * - copy the GitLab URL from the MR header and open an MR by a pasted URL
 * - add and remove GitLab emoji reactions from the MR header
 * - follow Jira references from the MR overview with the keyboard and copy each branch
 * - send merge actions to native GitLab and close a draft only after confirming
 * - preview paginated commits in the merge dialog without losing edits
 * - show the Commits tab total before loading the list and keep it across pages
 * - identify and switch between two GitLab users on the same host
 * - avatar titles map to the right authors, zero page/console errors
 */
import puppeteer from 'puppeteer-core';
import { checkDiscussion } from './browser/discussion/check.mjs';
import { checkCompactDiscussion } from './browser/discussion/compact-check.mjs';
import { checkFilesCommits, commitPage } from './browser/files/check-commits.mjs';
import { checkFileFind } from './browser/files/check-find.mjs';
import { checkFileMermaid, mermaidFilePath, mermaidGitLabHtml, mermaidMarkdown } from './browser/files/check-mermaid.mjs';
import { checkRepositoryPalette } from './browser/files/check-palette.mjs';
import { checkRemoteFiles } from './browser/files/check-remote.mjs';
import { checkFilesTree } from './browser/files/check-tree.mjs';
import { checkGroupTreeColumns } from './browser/group/check-tree-columns.mjs';
import { checkGroupTreeKeyboard } from './browser/group/check-tree-keyboard.mjs';
import { checkHistoryGestures } from './browser/history-gestures.mjs';
import { checkHomeActivity } from './browser/home/check-activity.mjs';
import { checkHomeKeyboard } from './browser/home/check-keyboard.mjs';
import { checkHomeMergeReadiness } from './browser/home/check-merge-readiness.mjs';
import { checkOfflineRecovery } from './browser/offline/check.mjs';
import { mockProxy } from './browser/mock-proxy.mjs';
import { checkPipelineEnvironments, createEnvironmentFixture } from './browser/pipeline-environments.mjs';
import { checkPipelineParity, createPipelineParityFixture } from './browser/pipeline-parity.mjs';
import { checkPipelineKeyboard } from './browser/pipelines/check-keyboard.mjs';
import { checkRequestDescription, descriptionFixture, descriptionFixtureHtml } from './browser/request-description.mjs';
import { checkAutoReviewComments } from './browser/review/auto-review-comments.mjs';
import { checkNavigation, navigationFile } from './browser/review/navigation/check.mjs';
import { checkMergeDialog } from './browser/review/merge-dialog.mjs';
import { checkVideoAttachment, videoAttachmentApiPath, videoAttachmentBody, videoAttachmentBytes, videoAttachmentHtml } from './browser/video-attachment.mjs';
import { watchDrawerTransition } from './browser/workspace/drawer-transition.mjs';

const BASE = process.env.BASE ?? 'http://localhost:1420';
const screenshotDir = process.env.GITHOME_SCREENSHOTS;
const environmentFixture = createEnvironmentFixture();
const reviewPerf = process.env.GITHOME_REVIEW_PERF === '1';
const pipelineEnvironmentsOnly = process.env.GITHOME_PIPELINE_ENVIRONMENTS === '1';
const pipelineParityOnly = process.env.GITHOME_PIPELINE_PARITY === '1';
const pipelineKeyboardOnly = process.env.GITHOME_PIPELINE_KEYBOARD === '1';
const jobTraceOnly = process.env.GITHOME_JOB_TRACE === '1';
const jobDiscussionOnly = process.env.GITHOME_JOB_DISCUSSION === '1';
const offlineOnly = process.env.GITHOME_OFFLINE === '1';
const reviewUpdateOnly = offlineOnly || process.env.GITHOME_REVIEW_UPDATE === '1';
const navigationOnly = process.env.GITHOME_NAVIGATION === '1';
const diffSearchOnly = navigationOnly || reviewUpdateOnly || process.env.GITHOME_DIFF_SEARCH === '1';
const filesOnly = process.env.GITHOME_FILES === '1';
const reviewCardOnly = process.env.GITHOME_REVIEW_CARD === '1';
const autoReviewCommentsOnly = process.env.GITHOME_AUTO_REVIEW_COMMENTS === '1';
const homeKeyboardOnly = process.env.GITHOME_HOME_KEYBOARD === '1';
const homeActivityHistory = Promise.withResolvers();
const homeProfile = Promise.withResolvers();
let homeActivityRefresh;
const groupTreeOnly = process.env.GITHOME_GROUP_TREE === '1';
const repositoryOverviewOnly = process.env.GITHOME_REPOSITORY_OVERVIEW === '1';
const mrListReactionsOnly = process.env.GITHOME_MR_LIST_REACTIONS === '1';
const mergeDialogOnly = process.env.GITHOME_MERGE_DIALOG === '1';
const mrMetadataOnly = process.env.GITHOME_MR_METADATA === '1';
const paletteOnly = process.env.GITHOME_PALETTE === '1';
let perfFixture;
const CHROME = process.env.CHROME_PATH ?? '/usr/bin/google-chrome';

const AUTHORS = ['Alice Smith', 'Bob Jones', 'Carol White', 'Dave Black', 'Eve Green'];

const failures = [];
const check = (label, ok, details = '') => {
  console.log(`${ok ? '  ✓' : '  ✗'} ${label}${details ? ` — ${details}` : ''}`);
  if (!ok) failures.push(label);
};

const swipe = async (page, fromX, fromY, toX, toY) => {
  const touch = await page.touchscreen.touchStart(fromX, fromY);
  for (let step = 1; step <= 10; step++) {
    await touch.move(
      Math.round(fromX + (toX - fromX) * step / 10),
      Math.round(fromY + (toY - fromY) * step / 10),
    );
  }
  await touch.end();
};

// ---------------------------------------------------------------- mock data

const user = (id, name) => ({
  id,
  name,
  username: name.toLowerCase().replace(/\s+/g, '.'),
  state: 'active',
  avatar_url: null,
  web_url: `https://gitlab.mock/${name}`,
});

const project = (id, name) => ({
  id,
  name,
  path: name,
  name_with_namespace: `group / ${name}`,
  path_with_namespace: `group/${name}`,
  description: `Mock project ${name}`,
  avatar_url: null,
  star_count: id,
  forks_count: 0,
  open_issues_count: 3,
  last_activity_at: '2026-07-27T10:00:00.000Z',
  created_at: '2025-01-01T10:00:00.000Z',
  default_branch: 'main',
  visibility: 'private',
  web_url: `https://gitlab.mock/group/${name}`,
  namespace: { id: 100, name: 'group', path: 'group', kind: 'group', avatar_url: null },
});

const mr = (iid, title, authorName) => ({
  id: 1000 + iid,
  iid,
  project_id: 1,
  title,
  description: `desc ${title}`,
  state: 'opened',
  draft: false,
  has_conflicts: false,
  source_branch: `feature/${iid}`,
  target_branch: 'main',
  author: user(200 + iid, authorName),
  assignees: [user(200 + iid, authorName)],
  reviewers: [user(300 + iid, `Reviewer ${iid}`)],
  upvotes: 0,
  downvotes: 0,
  user_notes_count: iid,
  created_at: '2026-07-20T10:00:00.000Z',
  updated_at: '2026-07-27T10:00:00.000Z',
  merged_at: null,
  closed_at: null,
  web_url: `https://gitlab.mock/group/alpha/-/merge_requests/${iid}`,
  references: { short: `!${iid}`, full: `group/alpha!${iid}` },
  labels: [],
  milestone: null,
  merge_status: 'can_be_merged',
  detailed_merge_status: 'mergeable',
  sha: 'abc123',
});

const projects = [
  project(1, 'alpha'),
  {
    ...project(2, 'beta'),
    path_with_namespace: 'group/platform/beta',
    web_url: 'https://gitlab.mock/group/platform/beta',
  },
  project(3, 'gamma'),
];
const oneui = { id: 401, name: 'oneui', full_path: 'oneui' };
const frontend = {
  id: 402,
  name: 'frontend',
  full_path: 'oneui/frontend',
  web_url: 'https://gitlab.mock/oneui/frontend',
  description: 'Frontend projects',
  visibility: 'internal',
};
const delivery = { id: 404, name: 'Delivery', full_path: 'oneui/frontend/delivery' };
const nova = {
  ...project(4, 'nova'),
  path_with_namespace: 'oneui/frontend/nova',
  web_url: 'https://gitlab.mock/oneui/frontend/nova',
};
const mrs = AUTHORS.map((name, i) => ({
  ...mr(i + 1, `Mock MR #${i + 1}`, name),
  upvotes: i === 0 ? undefined : i === 3 ? 9 : 0,
  downvotes: i === 2 ? undefined : 0,
}));
const longMrTitle = `Refactor the shared libraries for the microfrontend host and application ${'LongIdentifier'.repeat(12)}`;
const currentUser = user(1, 'Test User');
const secondUser = user(2, 'Mira Rivera');
const primaryConnection = { id: 'test-conn', gitlabUrl: 'https://gitlab.mock', gitToken: 'fake-token' };
const secondConnection = { ...primaryConnection, id: 'second-conn', gitToken: 'fake-second-token' };
const profile = user => ({ ...user, avatar_url: `https://gitlab.mock/uploads/avatars/${user.id}.png` });
const accountProfileRequests = [];
const accountProfiles = new Map([
  [primaryConnection.gitToken, profile(currentUser)],
  [secondConnection.gitToken, profile(secondUser)],
]);
const projectMrs = [
  ...mrs.map(item => item.iid === 4 ? { ...item, title: longMrTitle } : item),
  { ...mr(11, 'Refine navigation', currentUser.name), author: currentUser, assignees: [secondUser], draft: true },
  { ...mr(12, 'Update release notes', currentUser.name), author: currentUser, state: 'merged' },
  { ...mr(13, 'Replace sidebar', currentUser.name), author: currentUser, state: 'closed' },
  { ...mr(14, 'Archive release notes', AUTHORS[1]), state: 'closed' },
];
const authoredReadiness = [
  [21, 'Проверить кеширование запросов', 'ci_must_pass'],
  [22, 'Обновить конфигурацию проекта', 'not_approved'],
  [23, 'Добавить фильтры в журнал событий', 'mergeable'],
  [24, 'Перенести общие компоненты', 'draft_status'],
  [25, 'Проверить сборку для десктопа', 'ci_still_running'],
  [26, 'Упростить навигацию по проектам', 'conflict'],
].map(([iid, title, detailed_merge_status]) => ({
  ...mr(iid, title, currentUser.name),
  author: currentUser,
  detailed_merge_status,
  draft: detailed_merge_status === 'draft_status',
  has_conflicts: detailed_merge_status === 'conflict',
}));

const approver = { user: currentUser, approved_at: '2026-07-27T08:00:00Z' };
const completeApproval = { approvals_required: 1, approvals_left: 0, approved: true, approved_by: [approver] };
const approvalsByIid = new Map([
  [1, completeApproval],
  [2, { approvals_required: 2, approvals_left: 1, approved: false, approved_by: [approver] }],
  [3, completeApproval],
  [4, { approvals_required: 1, approvals_left: 1, approved: false, approved_by: [] }],
]);
const discussionCounts = [
  { iid: '1', resolvableDiscussionsCount: 2, resolvedDiscussionsCount: 2 },
  { iid: '2', resolvableDiscussionsCount: 3, resolvedDiscussionsCount: 2 },
  { iid: '3', resolvableDiscussionsCount: 0, resolvedDiscussionsCount: 0 },
  { iid: '4', resolvableDiscussionsCount: 1, resolvedDiscussionsCount: 1 },
  { iid: '11', resolvableDiscussionsCount: 2, resolvedDiscussionsCount: 0 },
];

const betaRequest = {
  ...mr(1, 'Review the beta deployment', AUTHORS[1]),
  id: 2001, project_id: 2, detailed_merge_status: 'requested_changes',
  references: { short: '!1', full: 'group/platform/beta!1' },
};
const pipeline = {
  id: 4821, iid: 31, project_id: 1, status: 'success', ref: 'refs/merge-requests/156/head',
  source: 'merge_request_event', sha: jobDiscussionOnly ? 'a'.repeat(40) : 'head-sha', duration: 82,
  web_url: 'https://gitlab.mock/group/alpha/-/pipelines/4821', created_at: '2026-07-27T08:00:00Z',
};
const pipelineParityFixture = createPipelineParityFixture(pipeline);
const linkedPipeline = {
  ...pipeline, id: 4819, ref: 'older-branch',
  web_url: 'https://gitlab.mock/group/alpha/-/pipelines/4819',
};
const pipelineJobs = Array.from({ length: 125 }, (_, index) => ({
  id: 700 + index, name: index === 0 ? 'typecheck' : `test-${index}`,
  stage: index === 0 ? 'build' : index === 124 ? 'deploy-dev' : 'test',
  status: index === 0 ? 'running' : 'success',
  runner: index === 0 ? { description: 'Docker runner' } : undefined,
  web_url: `https://gitlab.mock/group/alpha/-/jobs/${700 + index}`,
})).reverse();

const deploymentJobs = [
  { id: 1111, name: 'deploy-one', stage: 'infra-deploy-stage', status: 'manual' },
  { id: 1112, name: 'deploy-two', stage: 'infra-deploy-stage', status: 'manual' },
  { id: 1113, name: 'deploy-three', stage: 'infra-deploy-stage', status: 'manual' },
  { id: 1114, name: 'verify-infra', stage: 'verify', status: 'manual' },
  { id: 1115, name: 'deploy-active', stage: 'infra-deploy-stage', status: 'running' },
];
let testDeploymentActions = false;
let previousPipelineStatus = 'failed';
const playRequests = [];
const pendingPlayRequests = [];
const startedDeploymentJobs = new Set();

let pipelineTraceRequests = 0;

const tsxChange = {
  old_path: 'packages/feature-14/summary.tsx',
  new_path: 'packages/feature-14/summary.tsx',
  diff: [
    '@@ -1,3 +1,4 @@',
    ' import { Badge } from "./badge";',
    '-const badge = <Badge state="draft" />;',
    '+const badge = <Badge state="ready" />;',
    ' export default badge;',
    '+export const highlightLabel = "visible";',
  ].join('\n'),
};

const generatedPath = 'packages/feature-14/__generated__/schema.ts';
const generatedChange = {
  old_path: generatedPath,
  new_path: generatedPath,
  diff: '@@ -1 +1 @@\n-export const schemaVersion = 1;\n+export const schemaVersion = 2;\n',
  generated_file: true,
};

const largeMrChanges = Array.from({ length: 255 }, (_, index) => {
  if (index === 254) return tsxChange;
  const directory = String(Math.floor(index / 17)).padStart(2, '0');
  const path = `packages/feature-${directory}/file-${String(index).padStart(3, '0')}.ts`;
  return {
    old_path: path,
    new_path: path,
    diff: `@@ -1 +1 @@\n-const value = 0;\n+const value = ${index + 1};\n`,
  };
});

let progressiveDiffGate;
let pushedDiffGate;
const outage = { mode: false, head: undefined };

let inlineThreadLayout = false;
const withWideCodeLine = file => ({
  ...file,
  diff: file.diff.replace(/(^\+[^\n]+)(?=\n|$)/m, '$1 ' + 'wideCode'.repeat(160)),
});

const inlineLayoutThread = (file, author) => ({
  id: 'inline-layout-thread',
  individual_note: false,
  notes: [{
    id: 9811,
    body: 'Long inline comment wraps within the diff. '.repeat(25) + 'unbrokenText'.repeat(32),
    author, created_at: '2026-11-29T08:00:00Z', updated_at: '2026-11-29T08:00:00Z',
    can_update: true, resolvable: true, resolved: true, can_toggle_resolution: true,
    position: { position_type: 'text', old_path: file.old_path, new_path: file.new_path, new_line: 2 },
  }],
});

const longDiffLines = Array.from({ length: 180 }, (_, index) =>
  `+export const ${index === 165 ? 'virtualSearchTarget' : `line${index}`} = ${index};`,
);
const longDiffChange = {
  old_path: 'long-diff.ts',
  new_path: 'long-diff.ts',
  new_file: true,
  diff: ['@@ -0,0 +1,180 @@', ...longDiffLines].join('\n'),
};

const imageMrChanges = [
  {
    old_path: 'assets/old screenshot.PNG',
    new_path: 'assets/new screenshot.png',
    renamed_file: true,
    diff: '@@ -1 +1 @@\n-binary old data\n+binary new data\n',
  },
  { old_path: 'assets/added.JPG', new_path: 'assets/added.JPG', new_file: true },
  { old_path: 'assets/deleted.png', new_path: 'assets/deleted.png', deleted_file: true },
];
const pngBefore = Buffer.from(
  'iVBORw0KGgoAAAANSUhEUgAAAAQAAAADCAIAAAA7ljmRAAAAEElEQVR42mP8z4AATAy4OAAmdgEFDPIXWgAAAABJRU5ErkJggg==', 'base64',
);
const pngAfter = Buffer.from(
  'iVBORw0KGgoAAAANSUhEUgAAAAgAAAAFCAIAAAD38zoCAAAAE0lEQVR42mNkaGDACpgYGGguAQBAbgCKK+jhvAAAAABJRU5ErkJggg==', 'base64',
);
const jpeg = Buffer.from(
  '/9j/4AAQSkZJRgABAQAAAQABAAD/2wBDAAgGBgcGBQgHBwcJCQgKDBQNDAsLDBkSEw8UHRofHh0aHBwgJC4nICIsIxwcKDcpLDAxNDQ0Hyc5PTgyPC4zNDL/' +
  '2wBDAQkJCQwLDBgNDRgyIRwhMjIyMjIyMjIyMjIyMjIyMjIyMjIyMjIyMjIyMjIyMjIyMjIyMjIyMjIyMjIyMjIyMjL/wAARCAAGAAcDASIAAhEBAxEB/' +
  '8QAFQABAQAAAAAAAAAAAAAAAAAAAAf/xAAUEAEAAAAAAAAAAAAAAAAAAAAA/8QAFQEBAQAAAAAAAAAAAAAAAAAABQf/xAAUEQEAAAAAAAAAAAAAAAAAAAAA/9oADAMBAAIRAxEAPwCOALiMf//Z',
  'base64',
);
const imageResponses = new Map([
  ['base-sha:assets/old screenshot.PNG', pngBefore],
  ['head-sha:assets/new screenshot.png', pngAfter],
  ['head-sha:assets/added.JPG', jpeg],
  ['base-sha:assets/deleted.png', pngBefore],
]);
// The current image panels can still be visible while the older patch loads.
const previousImageResponses = new Map([
  ['previous-head-sha:assets/new screenshot.png', pngAfter],
  ['previous-head-sha:assets/added.JPG', jpeg],
]);
const fileSource = [
  'const pattern = platform.set(0);',
  ...Array.from({ length: 100 }, (_, i) => `// source line ${i}`),
  'platform.set(1);',
].join('\n');
const repositorySearchRequests = [];
let testVideoAttachment = false;
let testReadmeImages = false;
let markdownFallback = false;
const guidePath = 'packages/mf/README.md';
const guideText = '![MF DevTools](docs/assets/nova-with-spectra.png)\n\n[Добавить](docs/dev-stand.md#новый-микрофронт)';
const guideImage = '/group/alpha/-/blob/main/docs/assets/nova-with-spectra.png';
const imageDocPath = 'packages/mf/docs/dev-stand.md';
const imageDocText = '![DevTools](assets/open-devtools.png)\n\n![Connect](assets/app-connect.png)';
const readmeImageText = '# README with private images';
const readmeImageUpload = '/uploads/0123456789abcdef0123456789abcdef/readme.png';
const imageRequests = [];
const imageMrDiffRefs = { base_sha: 'base-sha', start_sha: 'incorrect-parent', head_sha: 'head-sha' };
const jiraBrowseUrl = 'https://tracker.example/jira/browse/';
const jiraProjectUrl = jiraBrowseUrl + 'NOVASUP';
const titleIssue = 'NOVASUP-1215';
const branchIssue = 'NOVASUP-1216';
const unlinkedIssue = 'NOVASUP-1217';
const unlinkedTitle = `${unlinkedIssue}: Refresh the preview`;
const issueUrl = key => jiraBrowseUrl + key;

async function openMrActions(page, header) {
  const trigger = `${header} summary::-p-text(Действия)`;
  await page.waitForSelector(trigger, { visible: true, timeout: 5000 });
  await page.focus(trigger);
  if (!await page.$eval(trigger, summary => summary.parentElement.open))
    await page.keyboard.press('Enter');
}
const externalIssueHtml = key =>
  `<a data-reference-type="external_issue" data-external-issue="${key}" href="${issueUrl(key)}">${key}</a>`;
const imageMr = {
  ...mr(156, `${titleIssue}: Compare image revisions`, AUTHORS[0]),
  description: 'Show both versions of a renamed file.',
  source_branch: `feature/${titleIssue}-${branchIssue}-image-diffs`,
  diff_refs: imageMrDiffRefs,
  head_pipeline: pipeline,
};
const branchPipeline = {
  ...pipeline, id: 4822, iid: 32, ref: imageMr.source_branch, source: 'push', status: 'failed',
  web_url: 'https://gitlab.mock/group/alpha/-/pipelines/4822',
};
let branchOnly = false;
let historyOnly = false;
const metadataUsers = [
  user(501, 'Review Candidate'),
  user(502, 'Second Reviewer'),
  ...Array.from({ length: 12 }, (_, i) => user(503 + i, `Team Member ${i + 1}`)),
];
const metadataLabels = [
  { id: 24, name: 'needs tests', color: '#fbca04' },
  { id: 21, name: 'bug', color: '#d73a4a' },
  { id: 22, name: 'documentation', color: '#0075ca' },
  { id: 23, name: 'enhancement', color: '#a2eeef' },
  { id: 11, name: 'workflow::ready', color: '#1068bf', description: 'Ready to review', is_project_label: false },
  { id: 12, name: 'archived example', color: '#666666', archived: true },
];
let testMrMetadata = false;
let metadataCanUpdate = true;
const metadataMutations = [];
const assignedReviewers = new Set();
const appliedLabels = new Set();

const fileDiscussionPath = '/git-proxy/gitlab.mock/api/v4/projects/1/merge_requests/156/discussions';
const isFileDiscussionPost = (req) =>
  req.method() === 'POST' && new URL(req.url()).pathname === fileDiscussionPath;

const reviewNotesPath = '/api/v4/projects/1/merge_requests/157/notes';
let reviewHead = 'head-sha';
let reviewPatch = tsxChange.diff;
let reviewCommentsEnabled = false;
let showSourceThreadFixtures = false;
let reviewIncludeGenerated = true;
let filePanePath;
let reviewNote;
const sourceReviewDiscussions = [];
const reviewWrites = [];
const readReviewPayload = body =>
  JSON.parse(body?.match(/<!-- githome-reviewed-files:v1\n(.+)\n-->/)?.[1] ?? 'null');
const reviewedFileRecords = body => {
  const payload = readReviewPayload(body);
  return (Array.isArray(payload) ? payload : payload?.f) ?? [];
};
const mergeTitle = 'Восстанавливать последний выбранный продукт на Главной';
const mergeSource = 'fix-selected-product-persistence';
const mergeRuns = new Map([
  ['173', { ...mr(173, mergeTitle, AUTHORS[0]), source_branch: mergeSource, target_branch: 'master' }],
  ['174', { ...mr(174, 'Runs on a train', AUTHORS[0]), draft: false }],
  ['175', { ...mr(175, 'Checks have not passed', AUTHORS[0]), draft: false }],
  ['176', { ...mr(176, 'Fast-forward merge only', AUTHORS[0]), draft: false }],
]);
const mergeCommits = new Map([
  ['173', ['Prepare merge fixture', 'Update merge fixture', 'Finish merge fixture']],
  ['174', ['Build merge train fixture']],
  ['175', []],
  ['176', ['Prepare fast-forward fixture']],
].map(([iid, titles]) => [iid, titles.map((title, index) => ({
  id: `${iid}${index}`.padEnd(40, '0'), short_id: `${iid}${index}0000`, title,
  author_name: 'Example developer', committed_date: '2026-11-24T12:00:00Z',
}))]));
const mergeCommitReads = [];
const mergeOptionReads = [];
const mergeInputs = [];
let mergeRejection = '';
let deferMergeCompletion = false;
let mergeOptionGate;
let mergeOptionRejection = '';
const cancelMergeInputs = [];
const closeWrites = [];

const route = (url, postData, token, method) => {
  const { pathname, searchParams } = new URL(url);
  const p = pathname.replace('/git-proxy/gitlab.mock', '');
  const parity = pipelineParityFixture.route(p, postData, method);
  if (parity !== undefined) return parity;
  if (/\/pipelines\/\d+\/test_report_summary$/.test(p)) {
    return { total: { count: 0, time: 0, success: 0, failed: 0, skipped: 0, error: 0 }, test_suites: [] };
  }
  if (p === '/api/v4/user') {
    accountProfileRequests.push(token);
    return accountProfiles.get(token) ?? {};
  }
  const closePath = p.match(/^\/api\/v4\/projects\/1\/merge_requests\/(\d+)$/);
  if (method === 'PUT' && closePath) {
    const iid = Number(closePath[1]);
    const item = projectMrs.find(item => item.iid === iid);
    const body = JSON.parse(postData);
    closeWrites.push({ iid, body });
    if (body.state_event === 'close') item.state = 'closed';
    return item;
  }
  if (p === '/api/v4/groups/oneui') return oneui;
  if (p === '/api/v4/groups/group%2Fplatform') return { id: 403, name: 'Platform', full_path: 'group/platform' };
  if (p === '/api/v4/groups/oneui%2Ffrontend') return frontend;
  if (p === '/api/v4/groups/401/subgroups') return [frontend];
  if (p === '/api/v4/groups/401/projects') return [];
  if (p === '/api/v4/groups/402/projects') return [nova];
  if (p === '/api/v4/groups/402/subgroups') return [delivery];
  if (p === '/api/v4/groups/404/projects') return [projects[2]];
  if (p === '/api/v4/projects/4' || p === '/api/v4/projects/oneui%2Ffrontend%2Fnova') return nova;
  if (p === '/api/v4/projects/1/merge_requests/156/versions') {
    return [2, 1].map(id => ({
      id,
      created_at: `2026-11-2${id}T12:00:00Z`,
      base_commit_sha: imageMrDiffRefs.base_sha,
      start_commit_sha: imageMrDiffRefs.start_sha,
      head_commit_sha: id === 2 ? imageMrDiffRefs.head_sha : 'previous-head-sha',
    }));
  }
  if (p === '/api/v4/projects/1/merge_requests/156/commits') {
    return [{
      id: 'a'.repeat(40), short_id: 'aaaaaaaa', title: 'Review workspace fixture',
      author_name: 'Example developer', committed_date: '2026-11-24T12:00:00Z',
      parent_ids: ['b'.repeat(40)],
    }];
  }
  if (p.endsWith(`/repository/commits/${'a'.repeat(40)}/diff`)) return [tsxChange];
  if (p === '/api/v4/merge_requests') {
    if (searchParams.get('state') === 'all') {
      const term = searchParams.get('search')?.toLowerCase();
      const iid = searchParams.get('iids[]');
      return [...projectMrs, betaRequest].filter(item =>
        iid ? item.iid === Number(iid) : !term || item.title.toLowerCase().includes(term));
    }
    return searchParams.get('scope') === 'created_by_me' ? [projectMrs.find(item => item.iid === 11)] : [mrs[0], betaRequest];
  }
  if (testMrMetadata && p === '/api/v4/projects/1/merge_requests/156/approval_state') {
    return { rules: [
      { id: 41, name: 'Code Owners', approvals_required: 2, approved_by: [], eligible_approvers: [metadataUsers[0]] },
      { id: 42, name: 'Frontend', approvals_required: 1, approved_by: [metadataUsers[1]], eligible_approvers: [metadataUsers[1], metadataUsers[2]] },
      { id: 43, name: 'Security', approvals_required: 1, approved_by: [], eligible_approvers: [metadataUsers[0], user(599, 'Security Approver')] },
    ] };
  }
  if (testMrMetadata && p === '/api/v4/projects/1/users') {
    const term = searchParams.get('search')?.toLowerCase() ?? '';
    return metadataUsers.filter(item => `${item.name} ${item.username}`.toLowerCase().includes(term));
  }
  if (testMrMetadata && p === '/api/v4/projects/1/labels') {
    if (method === 'POST') {
      const label = { id: 13, ...JSON.parse(postData) };
      metadataLabels.push(label);
      metadataMutations.push(['create', label.name, label.color, label.description]);
      return label;
    }
    const term = searchParams.get('search')?.toLowerCase() ?? '';
    return metadataLabels.filter(item => item.name.toLowerCase().includes(term));
  }
  if (p === '/api/v4/projects/1/pipelines') {
    if (searchParams.get('per_page') === '3' &&
        searchParams.get('order_by') === 'id' && searchParams.get('sort') === 'desc') {
      return [pipeline, linkedPipeline, { ...pipeline, id: 4818, ref: 'main', status: 'failed' }];
    }
    if (searchParams.has('sha')) {
      return !historyOnly && searchParams.get('sha') === 'head-sha' &&
        searchParams.get('scope') === 'branches' &&
        searchParams.get('ref') === imageMr.source_branch ? [branchPipeline] : [];
    }
    const username = searchParams.get('username');
    const source = searchParams.get('source');
    const status = searchParams.get('status');
    const ref = searchParams.get('ref');
    const tagsOnly = searchParams.get('scope') === 'tags';
    const nextPage = searchParams.get('page') === '2';
    if (tagsOnly || ref === 'v1.2.3') {
      const tags = [
        { ...pipeline, id: 4824, ref: 'v1.2.3' },
        { ...pipeline, id: 4823, ref: 'v1.2.2' },
      ];
      const candidates = tagsOnly ? tags : [...tags, { ...pipeline, id: 4825, ref: 'v1.2.3' }];
      return candidates.filter(run =>
        (!ref || ref === run.ref) && (!status || status === run.status) &&
        (!source || source === run.source) && (!username || username === currentUser.username));
    }
    const runs = nextPage ? [[{ ...pipeline, id: 4817 }, currentUser]] : [
      [pipeline, currentUser],
      [{ ...pipeline, id: 4818, sha: 'previous-sha',
        status: previousPipelineStatus, web_url: 'https://gitlab.mock/group/alpha/-/pipelines/4818' }, secondUser],
    ];
    return runs.filter(([run, author]) =>
      (!username || username === author.username) &&
      (!source || source === run.source) &&
      (!status || status === run.status) &&
      (!ref || ref === run.ref),
    ).map(([run]) => run);
  }
  const oldMrPipeline = {
    ...pipeline, id: 4818, iid: 29, sha: 'previous-sha', status: previousPipelineStatus,
    created_at: '2026-07-26T13:00:00Z', web_url: 'https://gitlab.mock/group/alpha/-/pipelines/4818',
  };
  if (p === '/api/v4/projects/1/merge_requests/156/pipelines') {
    return branchOnly ? [] : historyOnly ? [oldMrPipeline] : [pipeline, branchPipeline, oldMrPipeline];
  }
  if (p === '/api/v4/projects/1/pipelines/4818') return oldMrPipeline;
  if (method === 'POST' && p === '/api/v4/projects/1/pipelines/4818/retry') {
    previousPipelineStatus = 'running';
    return { ...oldMrPipeline, status: previousPipelineStatus };
  }
  if (method === 'POST' && p === '/api/v4/projects/1/pipelines/4818/cancel') {
    previousPipelineStatus = 'canceled';
    return { ...oldMrPipeline, status: previousPipelineStatus };
  }
  if (p === '/api/v4/projects/1/pipelines/4818/jobs') {
    return [{ id: 965, stage: 'build', name: 'previous-mr-build', status: previousPipelineStatus }];
  }
  if (/\/merge_requests\/\d+\/pipelines$/.test(p)) return [];
  if (p === '/api/v4/projects/1/pipelines/4822') return branchPipeline;
  if (p === '/api/v4/projects/1/pipelines/4822/jobs') {
    return [{ id: 901, stage: 'test', name: 'branch-test', status: 'failed' }];
  }
  if (p === '/api/v4/projects/1/pipelines/4821') return pipeline;
  if (testDeploymentActions && p === '/api/v4/projects/1') {
    return { ...projects[0], permissions: { project_access: { access_level: 30 } } };
  }
  if (p === '/api/v4/projects/group%2Falpha') return projects[0];
  if (p === '/api/v4/projects/group%2Fplatform%2Fbeta') return projects[1];
  if (p === '/api/v4/projects/1/pipelines/4819') return linkedPipeline;
  if (p === '/api/v4/projects/1/pipelines/4819/jobs') {
    return searchParams.get('page') === '2' ? [] : [{
      id: 966, name: 'older-pipeline-job', stage: 'build', status: 'success',
    }];
  }

  if (p === '/api/v4/projects/1/pipelines/4821/jobs') {
    if (testDeploymentActions) return deploymentJobs.map(job =>
      startedDeploymentJobs.has(job.id) ? { ...job, status: 'running' } : job);
    const page = Number(searchParams.get('page') ?? 1);
    const size = Number(searchParams.get('per_page') ?? 20);
    return pipelineJobs.slice((page - 1) * size, page * size);
  }
  if (p === '/api/v4/markdown') {
    const { text = '', project, gfm } = JSON.parse(postData ?? '{}');
    if (text === mermaidMarkdown) return { html: mermaidGitLabHtml };
    if (text === descriptionFixture) return { html: descriptionFixtureHtml };
    if (text === videoAttachmentBody) return { html: videoAttachmentHtml };
    if (text === guideText) return { html:
      `<a class="no-attachment-icon" href="${guideImage}"><img class="lazy gfm" alt="MF DevTools" ` +
      `src="data:image/gif;base64,R0lGODlhAQABAAD/ACwAAAAAAQABAAACADs=" data-src="${guideImage}"></a>` +
      '<a href="/group/alpha/-/blob/main/docs/dev-stand.md#' + encodeURIComponent('новый-микрофронт') + '">Добавить</a>' };
    if (text === imageDocText) return { html:
      '<h2 id="start">Start</h2>' + '<p>Intro</p>'.repeat(80) +
      '<h2 id="user-content-новый-микрофронт">Новый микрофронт</h2><a href="#start">Start</a>' +
      '<img src="data:image/gif;base64,R0lGODlhAQABAAD/ACwAAAAAAQABAAACADs=" data-src="/group/alpha/-/raw/main/assets/open-devtools.png" alt="DevTools">' +
      '<img src="assets/app-connect.png" alt="Connect">' };
    if (text === readmeImageText) return { html:
      '<img src="../assets/Screen%20shot.png" alt="relative">' +
      '<img src="/group/alpha/-/raw/main/diagram.png" alt="raw">' +
      '<img src="/group/alpha/-/raw/main/logo.png" data-canonical-src="./logo.png" alt="canonical">' +
      '<img src="/-/project/1' + readmeImageUpload + '" alt="attachment">' };
    if (text === unlinkedIssue) return { html: '' };
    const rendered = project === 'group/alpha' && gfm && text.includes(branchIssue)
      ? externalIssueHtml(branchIssue)
      : text.replaceAll('&', '&amp;').replaceAll('<', '&lt;').replaceAll('>', '&gt;');
    return { html: `<p>${rendered}</p>` };
  }
  const userProfileId = p.match(/^\/api\/v4\/users\/(\d+)$/)?.[1];
  if (userProfileId) {
    return [currentUser, secondUser, ...mrs.map(item => item.author)]
      .find(user => String(user.id) === userProfileId)
      ?? null;
  }
  if (p === '/api/v4/users') {
    const search = searchParams.get('search')?.toLowerCase();
    const username = searchParams.get('username')?.toLowerCase();
    return [currentUser, ...mrs.map(item => item.author)].filter(user =>
      (!username || user.username.toLowerCase() === username) &&
      (!search || user.name.toLowerCase().includes(search) || user.username.includes(search)),
    );
  }
  if (p === '/api/v4/projects/1/merge_requests') {
    const state = searchParams.get('state');
    const author = searchParams.get('author_username');
    const iid = searchParams.get('iids[]');
    const search = searchParams.get('search')?.toLowerCase();
    const matches = projectMrs.filter(item =>
      (!state || state === 'all' || item.state === state) &&
      (!author || item.author.username === author) &&
      (searchParams.get('scope') !== 'created_by_me' || item.author.id === accountProfiles.get(token)?.id) &&
      (!iid || String(item.iid) === iid) &&
      (!search || item.title.toLowerCase().includes(search)),
    );
    if (searchParams.get('per_page') === '10' && state === 'opened' &&
        searchParams.get('scope') === 'all' && searchParams.get('order_by') === 'updated_at' &&
        searchParams.get('sort') === 'desc') {
      return matches.toReversed().slice(0, 10);
    }
    return matches;
  }
  if (repositoryOverviewOnly && p === '/api/v4/projects/2/merge_requests') {
    return Array.from({ length: 10 }, (_, index) => ({
      ...mr(index + 1, `Beta MR #${index + 1}`, AUTHORS[0]),
      project_id: 2,
    }));
  }
  if (repositoryOverviewOnly && p === '/api/v4/projects/3/merge_requests') return [];
  if (/^\/api\/v4\/projects\/\d+$/.test(p)) {
    const id = Number(p.split('/').pop());
    return projects.find((pr) => pr.id === id) ?? projects[0];
  }
  if (perfFixture && p.endsWith('/155/discussions')) return perfFixture.discussions;
  if (p.endsWith('/155/diffs_metadata.json')) {
    return { size: 608, real_size: '608', added_lines: 6322, removed_lines: 7065, render_overflow_warning: false };
  }
  if (perfFixture && p.endsWith('/155/diffs_batch.json')) return { diff_files: perfFixture.files };
  if (p.endsWith('/diffs_batch.json')) {
    if (reviewCardOnly && p.includes('/4/')) {
      return { diff_files: [{ ...longDiffChange, added_lines: 741, removed_lines: 71 }] };
    }
    if (p.includes('/156/') && searchParams.get('diff_id') === '1') return { diff_files: [generatedChange] };
    if (inlineThreadLayout && p.includes('/157/')) return { diff_files: [withWideCodeLine(tsxChange)] };
    if (inlineThreadLayout && p.includes('/159/')) return { diff_files: [withWideCodeLine(longDiffChange)] };
    if (p.includes('/155/')) return { diff_files: largeMrChanges };
    if (p.includes('/157/')) return {
      diff_files: filePanePath
        ? [{ ...tsxChange, old_path: filePanePath, new_path: filePanePath }]
        : [{ ...tsxChange, diff: reviewPatch }, ...(reviewIncludeGenerated ? [generatedChange] : [])],
    };
    if (p.includes('/159/')) return { diff_files: [longDiffChange] };
    if (p.includes('/171/')) return {
      diff_files: pushedDiffGate ? [
        { ...longDiffChange, old_path: 'added-before.ts', new_path: 'added-before.ts' },
        { ...longDiffChange, diff: longDiffChange.diff.replace('virtualSearchTarget', 'updatedSearchTarget') },
      ] : [longDiffChange],
    };
    if (p.includes('/160/')) return { diff_files: [tsxChange, generatedChange] };
    return { diff_files: p.includes('/156/') ? imageMrChanges : [] };
  }
  if (p.endsWith('/merge_requests/155')) {
    return {
      ...mr(155, 'Large MR', AUTHORS[0]),
      ...(perfFixture?.rawFile ? { diff_refs: { head_sha: 'head-sha', base_sha: 'base-sha', start_sha: 'base-sha' } } : {}),
    };
  }
  if (p.endsWith('/merge_requests/157')) {
    return {
      ...mr(157, 'TSX MR', AUTHORS[0]),
      diff_refs: {
        base_sha: 'base-sha',
        head_sha: reviewHead,
        ...(reviewCommentsEnabled ? { start_sha: 'start-sha' } : {}),
      },
    };
  }
  if (p === reviewNotesPath && method === 'POST' || p === reviewNotesPath + '/901' && method === 'PUT') {
    const { body } = JSON.parse(postData);
    const now = new Date().toISOString();
    if (JSON.stringify(reviewedFileRecords(reviewNote?.body)) !== JSON.stringify(reviewedFileRecords(body))) {
      reviewWrites.push(method);
    }
    reviewNote = { id: 901, body, author: accountProfiles.get(token), created_at: reviewNote?.created_at ?? now, updated_at: now };
    return reviewNote;
  }
  if (inlineThreadLayout && method === 'GET' &&
      /^\/api\/v4\/projects\/1\/merge_requests\/(157|159)\/discussions$/.test(p)) {
    return [
      inlineLayoutThread(p.includes('/157/') ? tsxChange : longDiffChange, currentUser),
      {
        id: 'general-thread-for-folding',
        individual_note: false,
        notes: [{
          id: 9812, body: 'General thread for folding', author: currentUser,
          created_at: '2026-11-29T08:00:00Z', resolvable: true, resolved: false,
        }],
      },
    ];
  }
  if (p === '/api/v4/projects/1/merge_requests/157/discussions') {
    if (method === 'POST') {
      const { body, position } = JSON.parse(postData);
      const discussion = {
        id: 'source-review-' + sourceReviewDiscussions.length,
        individual_note: false,
        notes: [{
          id: 981 + sourceReviewDiscussions.length, body, position,
          author: accountProfiles.get(token), created_at: new Date().toISOString(),
        }],
      };
      sourceReviewDiscussions.push(discussion);
      return discussion;
    }
    return [
      ...(reviewNote ? [{ id: 'review-note', individual_note: true, notes: [reviewNote] }] : []),
      ...(showSourceThreadFixtures ? [false, true].map((resolved, index) => ({
        id: `files-thread-${index}`,
        individual_note: false,
        notes: [{
          id: 25001 + index,
          body: resolved ? 'Resolved source thread' : 'Open source thread',
          author: accountProfiles.get(token),
          created_at: '2026-11-29T08:00:00Z',
          resolvable: true,
          resolved,
          position: {
            position_type: 'text', head_sha: 'head-sha', base_sha: 'base-sha', start_sha: 'start-sha',
            new_path: tsxChange.new_path, old_path: tsxChange.old_path, new_line: resolved ? 3 : 2,
          },
        }],
      })) : []),
      ...sourceReviewDiscussions,
    ];
  }
  const replyThreadId = p.match(/^\/api\/v4\/projects\/1\/merge_requests\/157\/discussions\/(source-review-\d+)\/notes$/)?.[1];
  if (replyThreadId && method === 'POST') {
    const discussion = sourceReviewDiscussions.find(({ id }) => id === replyThreadId);
    if (discussion) {
      const { body } = JSON.parse(postData);
      const note = {
        id: 18000 + Number(replyThreadId.split('-').at(-1)) * 100 + discussion.notes.length,
        body, author: accountProfiles.get(token), created_at: new Date().toISOString(),
      };
      discussion.notes.push(note);
      return note;
    }
  }
  if (p.endsWith('/merge_requests/169')) return mr(169, 'MR opened by link', AUTHORS[0]);
  if (reviewCardOnly && p.endsWith('/merge_requests/11')) {
    return { ...projectMrs.find(({ iid }) => iid === 11), reviewers: [] };
  }
  if (reviewCardOnly && p.endsWith('/merge_requests/4/draft_notes')) return [];
  if (reviewCardOnly && p.endsWith('/merge_requests/4')) {
    const sha = 'd'.repeat(40);
    return { ...mr(4, 'Active review', AUTHORS[0]), reviewers: [], changes_count: '39', sha,
      diff_refs: { base_sha: 'a'.repeat(40), start_sha: 'b'.repeat(40), head_sha: sha } };
  }
  if (p.endsWith('/merge_requests/159')) {
    return {
      ...mr(159, 'Long diff', AUTHORS[0]),
      diff_refs: { base_sha: 'base-sha', start_sha: 'start-sha', head_sha: 'head-sha' },
    };
  }
  if (p.endsWith('/merge_requests/171')) {
    const head = outage.head ?? (pushedDiffGate ? 'pushed-head' : 'old-head');
    return {
      ...mr(171, pushedDiffGate ? 'Updated review diff' : 'Original review diff', AUTHORS[0]),
      ...(offlineOnly && { author: profile(currentUser) }),
      sha: head,
      diff_refs: { base_sha: 'base-sha', start_sha: 'start-sha', head_sha: head },
    };
  }
  if (p.endsWith('/merge_requests/160')) {
    return {
      ...mr(160, 'Упростить обновление конфигурации', 'Алексей Иванов'),
      description: descriptionFixture,
      source_branch: 'feature/simplify-config-reload',
      user_notes_count: 2,
    };
  }
  if (testVideoAttachment && p === '/api/v4/projects/1/merge_requests/160/discussions') {
    return [{
      id: 'video-attachment',
      individual_note: true,
      notes: [{ id: 9216, body: videoAttachmentBody, author: currentUser, created_at: '2026-11-29T08:00:00Z' }],
    }];
  }
  if (p.endsWith('/merge_requests/158')) {
    return { ...mr(158, unlinkedTitle, AUTHORS[0]), description: '', title_html: unlinkedTitle };
  }
  if (p.endsWith('/merge_requests/156')) {
    const detail = branchOnly || historyOnly ? { ...imageMr, head_pipeline: null } : { ...imageMr };
    if (testMrMetadata) {
      detail.reviewers = metadataUsers.filter(item => assignedReviewers.has(item.username));
      detail.labels = metadataLabels.filter(item => appliedLabels.has(item.id)).map(item => item.name);
    }
    return searchParams.get('render_html') === 'true'
      ? { ...detail, title_html: detail.title.replace(titleIssue, externalIssueHtml(titleIssue)) }
      : detail;
  }
  if (/merge_requests\/\d+\/(versions|discussions|reviewers)$/.test(p)) return [];
  const approvals = p.match(/^\/api\/v4\/projects\/(\d+)\/merge_requests\/(\d+)\/approvals$/);
  if (approvals) return approvals[1] === '1' ? approvalsByIid.get(Number(approvals[2])) ?? {} : {};
  const mergeRun = p.match(/^\/api\/v4\/projects\/1\/merge_requests\/(17[3456])$/);
  if (mergeRun) return mergeRuns.get(mergeRun[1]);
  if (p === '/api/v4/projects/1/merge_requests/174/cancel_merge_when_pipeline_succeeds') {
    cancelMergeInputs.push({ method, token });
    mergeRuns.get('174').merge_when_pipeline_succeeds = false;
    return { status: 'success' };
  }
  if (/merge_requests\/\d+/.test(p)) {
    const iid = Number(p.match(/merge_requests\/(\d+)/)[1]);
    return projectMrs.find((m) => m.iid === iid) ?? mrs[0];
  }
  if (p.includes('merge_requests')) return mrs;
  if (p.includes('/repository/readme')) {
    if (testReadmeImages) return {
      file_name: 'README.md', file_path: 'docs/start/README.md', content: readmeImageText,
    };
    return { file_name: 'README.md', file_path: 'README.md', content: '# alpha\n\nmock readme content' };
  }
  if (p === '/api/v4/projects/1/search') {
    const query = searchParams.get('search');
    repositorySearchRequests.push(query);
    if (query === 'filename:*summary*')
      return [{ path: tsxChange.new_path, basename: 'summary.tsx' }];
    return query === 'platform.set'
      ? [{ path: tsxChange.new_path, startline: 101, data: 'platform.set(1);' }]
      : [];
  }
  if (p === '/api/v4/projects/1/repository/tree') {
    const path = searchParams.get('path') ?? '';
    const items = {
      '': [['packages', 'tree'], ['assets', 'tree']],
      packages: [['packages/feature-14', 'tree']],
      'packages/feature-14': [[tsxChange.new_path, 'blob']],
    };
    const entries = items[path] ?? [];
    if (offlineOnly && !path) entries.push(['unopened.ts', 'blob']);
    if (!path && searchParams.get('ref') === 'sticky-tree') {
      entries.push(...Array.from({ length: 40 }, (_, index) => [`file-${index}.ts`, 'blob']));
    }
    return entries.map(([path, type]) => ({
      id: path, path, type, name: path.split('/').at(-1),
      mode: type === 'tree' ? '040000' : '100644',
    }));
  }
  if (p.includes('/repository/branches')) {
    return [
      {
        name: 'main',
        default: true,
        merged: false,
        protected: true,
        web_url: 'https://gitlab.mock/group/alpha/-/tree/main',
        commit: {
          id: 'commit1',
          short_id: 'commit1',
          title: 'init',
          message: 'init',
          author_name: 'Alice Smith',
          authored_date: '2026-07-01T00:00:00Z',
          created_at: '2026-07-01T00:00:00Z',
        },
      },
    ].filter(({ name }) => name.includes(searchParams.get('search') ?? ''));
  }
  if (p === '/api/v4/projects/1/repository/tags') {
    return [{ name: 'v1.2.3' }, { name: 'v1.2.2' }].filter(({ name }) =>
      name.includes(searchParams.get('search') ?? ''));
  }
  if (/\/repository\/(tree|commits|tags|contributors)/.test(p)) return [];
  if (p.includes('/languages')) return { TypeScript: 80.0, CSS: 20.0 };
  if (/\/(members|milestones|labels|releases|pipelines|issues|events|hooks|approvals)\b/.test(p)) return [];
  if (p.includes('projects')) return projects;
  if (p === '/api/graphql') {
    const { query, variables } = JSON.parse(postData ?? '{}');
    if (query?.includes('query GitHomeMergeChecks')) {
      const failed = {
        '174': [{ identifier: 'CI_MUST_PASS', status: 'FAILED' }],
        '175': [
          { identifier: 'JIRA_ASSOCIATION_MISSING', status: 'FAILED' },
          { identifier: 'NOT_APPROVED', status: 'FAILED' },
        ],
      }[variables.iid] ?? [];
      return { data: { project: { mergeRequest: { mergeabilityChecks: [
        ...failed,
        { identifier: 'CONFLICT', status: 'SUCCESS' },
        { identifier: 'NEED_REBASE', status: 'CHECKING' },
      ] } } } };
    }
    if (query?.includes('query GitHomeMergeOptions')) {
      const run = mergeRuns.get(variables.iid);
      mergeOptionReads.push(variables.iid);
      if (mergeOptionRejection) return { errors: [{ message: mergeOptionRejection }] };
      return { data: { project: { mergeRequestsFfOnlyEnabled: run.iid === 176, mergeRequest: {
        mergeable: run.iid === 173 || run.iid === 176,
        mergeOngoing: false,
        autoMergeEnabled: run.merge_when_pipeline_succeeds ?? false,
        availableAutoMergeStrategies: run.iid === 174 ? ['merge_train'] : [],
        diffHeadSha: 'reviewed-head',
        shouldRemoveSourceBranch: false, forceRemoveSourceBranch: true,
        commitCount: mergeCommits.get(variables.iid)?.length ?? 0,
        squashReadOnly: run.iid !== 173, squashOnMerge: run.iid === 174,
        defaultMergeCommitMessage: run.iid === 173
          ? `Merge branch '${mergeSource}' into 'master'\n\n${mergeTitle}\n\nSee merge request group/alpha!173`
          : 'Default merge message',
        defaultSquashCommitMessage: 'Default squash message',
        mergeError: null,
        headPipeline: { status: run.iid === 173 ? 'SUCCESS' : 'RUNNING' },
        userPermissions: { canMerge: true, removeSourceBranch: run.iid !== 176 },
      } } } };
    }
    if (query?.includes('mutation GitHomeMergeRequest')) {
      const input = variables.input;
      const run = mergeRuns.get(input.iid);
      mergeInputs.push(input);
      if (mergeRejection) {
        return { data: { mergeRequestAccept: { errors: [mergeRejection], mergeRequest: null } } };
      }
      if (input.strategy) run.merge_when_pipeline_succeeds = true;
      else run.state = deferMergeCompletion ? 'locked' : 'merged';
      return { data: { mergeRequestAccept: {
        errors: [], mergeRequest: { state: run.state.toUpperCase(), autoMergeEnabled: run.merge_when_pipeline_succeeds ?? false },
      } } };
    }
    if (query?.includes('query MrMetadata') && variables.path === 'group/alpha' && mergeCommits.has(variables.iid)) {
      const mergeRequest = query.includes('commitCount') ? { commitCount: mergeCommits.get(variables.iid).length } : {};
      return { data: { project: { mergeRequest } } };
    }
    if (testMrMetadata && query?.includes('query MrMetadata')) {
      return { data: { project: {
        userPermissions: { createLabel: metadataCanUpdate },
        mergeRequest: {
          userPermissions: { updateMergeRequest: metadataCanUpdate },
          labels: {
            nodes: metadataLabels.filter(item => appliedLabels.has(item.id)).map(item => ({
              id: `gid://gitlab/Label/${item.id}`, title: item.name, color: item.color, description: item.description,
            })),
          },
        },
      } } };
    }
    if (testMrMetadata && query?.includes('mutation ChangeMrReviewer')) {
      metadataMutations.push(['reviewer', variables.username, variables.mode]);
      if (variables.mode === 'APPEND') assignedReviewers.add(variables.username);
      else assignedReviewers.delete(variables.username);
      return { data: { mergeRequestSetReviewers: { errors: [] } } };
    }
    if (testMrMetadata && query?.includes('mutation RequestMrRereview')) {
      metadataMutations.push(['rereview', variables.user]);
      return { data: { mergeRequestReviewerRereview: { errors: [] } } };
    }
    if (testMrMetadata && query?.includes('mutation ChangeMrLabel')) {
      const id = Number(variables.label.split('/').at(-1));
      metadataMutations.push(['label', id, variables.mode]);
      if (variables.mode === 'APPEND') appliedLabels.add(id);
      else appliedLabels.delete(id);
      return { data: { mergeRequestSetLabels: { errors: [] } } };
    }
    if (query?.includes('query PipelineUsers') && variables.path === 'group/alpha') {
      const runs = Object.entries(variables).filter(([key]) => key.startsWith('run'));
      const users = {
        'gid://gitlab/Ci::Pipeline/4821': {
          ...currentUser,
          avatar_url: `data:image/png;base64,${pngBefore.toString('base64')}`,
        },
        'gid://gitlab/Ci::Pipeline/4818': { username: secondUser.username },
      };
      return { data: { project: Object.fromEntries(runs.map(([key, id]) =>
        [key, { user: users[id] ?? null }])) } };
    }
    if (query?.includes('query PipelineJobSummaries') && variables.path === 'group/alpha') {
      const runs = Object.entries(variables).filter(([key]) => key.startsWith('run'));
      return { data: { project: Object.fromEntries(runs.map(([key, id]) => [
        key, { stages: {
          nodes: ['test', 'deploy-front', 'verify', 'package', 'publish', 'notify'].map(name => ({ name })),
          pageInfo: { hasNextPage: false, endCursor: null },
        }, jobs: {
          nodes: [
            { id: 'gid://gitlab/Ci::Build/404', name: 'verify-prod', status: 'SKIPPED', stage: { name: 'verify' } },
            { id: 'gid://gitlab/Ci::Build/401', name: 'lint', status: 'SUCCESS', finishedAt: '2026-12-10T13:00:00Z', stage: { name: 'test' } },
            { id: 'gid://gitlab/Ci::Build/402', name: 'deploy-dev', status: 'MANUAL', stage: { name: 'test' } },
            { id: 'gid://gitlab/Ci::Build/403', name: 'deploy-prod', status: id.endsWith('/4821') ? 'SUCCESS' : 'MANUAL', finishedAt: '2026-12-10T12:00:00Z', stage: { name: 'test' } },
            { id: 'gid://gitlab/Ci::Build/405', name: 'publish', status: 'PENDING', stage: { name: 'deploy-front' } },
            { id: 'gid://gitlab/Ci::Build/406', name: 'package', status: 'RUNNING', startedAt: '2026-12-10T13:15:00Z', stage: { name: 'package' } },
            { id: 'gid://gitlab/Ci::Build/407', name: 'publish-artifact', status: 'PENDING', stage: { name: 'publish' } },
            { id: 'gid://gitlab/Ci::Build/408', name: 'notify', status: id.endsWith('/4821') ? 'FAILED' : 'RUNNING', startedAt: '2026-12-10T13:10:00Z', finishedAt: id.endsWith('/4821') ? '2026-12-10T13:20:00Z' : null, stage: { name: 'notify' } },
          ],
          pageInfo: { hasNextPage: false, endCursor: null },
        } },
      ])) } };
    }
    if ((query?.includes('PipelineStageOrder') || query?.includes('PipelineGraphMetadata')) &&
      variables.id === 'gid://gitlab/Ci::Pipeline/4821' && !testDeploymentActions) {
      return { data: { project: { pipeline: { stages: {
        nodes: [{ name: 'test' }, { name: 'build' }, { name: 'deploy-dev' }],
        pageInfo: { hasNextPage: false, endCursor: null },
      } } } } };
    }
    if (query?.includes('MergeRequestDiscussionSummaries')) {
      const nodes = variables.projectPath === 'group/alpha'
        ? discussionCounts.filter(node => variables.iids.includes(node.iid))
        : [];
      return { data: { project: { mergeRequests: { nodes, pageInfo: { hasNextPage: false, endCursor: null } } } } };
    }
    return { data: {} };
  }
  return null; // fallback: []
};

// ---------------------------------------------------------------- run

const browser = await puppeteer.launch({
  executablePath: CHROME,
  headless: 'new',
  args: ['--no-sandbox', '--disable-dev-shm-usage'],
});

if (!reviewPerf && !jobTraceOnly && !jobDiscussionOnly && !pipelineParityOnly && !pipelineKeyboardOnly && !pipelineEnvironmentsOnly && !diffSearchOnly && !filesOnly && !reviewCardOnly && !autoReviewCommentsOnly && !homeKeyboardOnly && !groupTreeOnly && !repositoryOverviewOnly && !mrListReactionsOnly && !mergeDialogOnly && !mrMetadataOnly && !paletteOnly) {
await checkDiscussion({ browser, base: BASE, check });
await checkCompactDiscussion({ browser, base: BASE, check });
try {
  await checkHistoryGestures({ browser, base: BASE, check });
} catch (error) {
  check('desktop trackpad history previews', false, String(error));
}
const localePage = await browser.newPage();
try {
  await localePage.setExtraHTTPHeaders({ 'Accept-Language': 'ru-RU' });
  await localePage.goto(BASE);
  await localePage.waitForFunction(() =>
    document.querySelector('main')?.innerText.includes('Connect to GitLab'));
  check('fresh sessions use English', await localePage.evaluate(() =>
    document.documentElement.lang === 'en' &&
    document.querySelector('main').innerText.includes('Connect to GitLab')));
  await localePage.click('button[aria-label="Settings"]');
  const picker = 'dialog[open] select';
  await localePage.waitForSelector(picker);
  for (const [lang, title, theme, home] of [
    ['ru', 'Настройки', 'Светлая', 'Подключите GitLab'],
    ['fr', 'Paramètres', 'Clair', 'Connexion à GitLab'],
    ['zh-CN', '设置', '浅色', '连接到 GitLab'],
    ['en', 'Settings', 'Light', 'Connect to GitLab'],
  ]) {
    await localePage.select(picker, lang);
    await localePage.waitForFunction((lang, title, theme, home) =>
      document.documentElement.lang === lang &&
      document.querySelector('dialog[open] h2')?.textContent.trim() === title &&
      Array.from(document.querySelectorAll('dialog[open] button')).some(button => button.innerText.trim() === theme) &&
      document.querySelector('main').textContent.includes(home),
    { timeout: 5000 }, lang, title, theme, home);
    check(`settings and home switch immediately to ${lang}`, true);
  }
  await localePage.select(picker, 'zh-CN');
  await localePage.reload();
  await localePage.waitForSelector('button[aria-label="设置"]');
  await localePage.click('button[aria-label="设置"]');
  await localePage.waitForSelector(picker);
  check('selected locale persists after reload', await localePage.$eval(picker,
    select => select.value === 'zh-CN' && document.documentElement.lang === 'zh-CN'));
} catch (error) {
  check('interface language settings', false, String(error));
} finally {
  await localePage.close();
}
}

const page = await browser.newPage();
// Scenarios that replace server fixtures must not hydrate snapshots of the
// previous fixture. Keep preferences and credentials across these navigations.
const resetSnapshots = async () => {
  await page.goto('about:blank');
  const session = await page.createCDPSession();
  try {
    await session.send('Storage.clearDataForOrigin', {
      origin: new URL(BASE).origin, storageTypes: 'indexeddb',
    });
  } finally {
    await session.detach();
  }
};
const pageErrors = [];
const consoleErrors = [];
// Chromium logs HTTP failures even when the application handles a deliberate
// negative response. Match only the exact requests served by these fixtures.
const expectedHttpErrors = new Map();
function expectHttpError(url, status) {
  const key = `${status} ${url}`;
  expectedHttpErrors.set(key, (expectedHttpErrors.get(key) ?? 0) + 1);
}

page.on('pageerror', (e) => pageErrors.push(String(e)));
page.on('console', async (msg) => {
  if (msg.type() !== 'error') return;
  const { url } = msg.location();
  const status = msg.text().match(/^Failed to load resource: the server responded with a status of (\d+) /)?.[1];
  const key = `${status} ${url}`;
  const remaining = expectedHttpErrors.get(key);
  if (remaining) {
    if (remaining === 1) expectedHttpErrors.delete(key);
    else expectedHttpErrors.set(key, remaining - 1);
    return;
  }
  const parts = await Promise.all(msg.args().slice(1).map(arg => arg.jsonValue().catch(() => undefined)));
  consoleErrors.push([msg.text(), url?.split(/[?#]/)[0], ...parts].filter(Boolean).join(' '));
});

const { identifier: connectionSetup } = await page.evaluateOnNewDocument((connection, other) => {
  if (location.origin === 'null') return;
  localStorage.setItem('githome.language', 'ru');
  if (!localStorage.getItem('githome:connections')) {
    const items = other ? [connection, other] : [connection];
    localStorage.setItem('githome:connections', JSON.stringify({ items, activeId: connection.id }));
  }
}, primaryConnection, homeKeyboardOnly ? secondConnection : null);

const openByLinkDetailRequests = [];
const openByLinkSecondary = Promise.withResolvers();
let reviewRefreshGate;
let readmeImageGate;
const mrAwards = [{ id: 1, name: 'thumbsup', user: secondUser }];
const listAwards = [
  [1, ['thumbsup', 'thumbsup', 'thumbsup', 'thumbsdown', 'heart']],
  [2, ['thumbsup', 'thumbsup']],
  [3, ['thumbsdown']],
];
let nextAwardId = 2;
const awardsByIid = new Map(listAwards.map(([iid, names]) => [
  iid, names.map((name, index) => ({ id: nextAwardId++, name, user: user(index + 200, `Voter ${index}`) })),
]));
awardsByIid.set(156, mrAwards);
await mockProxy(page, '*/git-proxy/*', async (req) => {
  const url = req.url();
  if (url.includes('/git-proxy/')) {
    const requestUrl = new URL(url);
    // Keep this lookup pending until the user edits the link.
    if (requestUrl.pathname.endsWith('/projects/group%2Falpha/merge_requests/61')) return;
    if (outage.mode && (outage.mode === 'all' || !/\/merge_requests\/(171|159)$/.test(requestUrl.pathname))) {
      await req.respond({ status: 502, contentType: 'text/plain', body: 'GitLab proxy error' });
      return;
    }
    const stressResponse = perfFixture?.paginate?.(requestUrl);
    if (stressResponse) {
      await req.respond(stressResponse);
      return;
    }
    if (mergeOptionGate && requestUrl.pathname.endsWith('/api/graphql') &&
        req.postData()?.includes('query GitHomeMergeOptions')) {
      await mergeOptionGate;
    }
    if (reviewRefreshGate && requestUrl.pathname.endsWith('/merge_requests/159')) {
      await reviewRefreshGate.promise;
    }
    if (pushedDiffGate && requestUrl.pathname.endsWith('/171/diffs_batch.json')) {
      const gate = pushedDiffGate;
      const body = JSON.stringify(route(url, req.postData(), req.headers()['private-token'], req.method()));
      gate.requested.resolve();
      void gate.release.promise.then(() => req.respond({
        status: 200, contentType: 'application/json', body,
      })).catch(() => {});
      return;
    }
    const gate = progressiveDiffGate;
    if (gate && requestUrl.pathname.endsWith('/155/diffs_batch.json')) {
      const secondPage = requestUrl.searchParams.get('page') === '2';
      const send = () => req.respond({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify({
          diff_files: secondPage ? largeMrChanges.slice(100) : largeMrChanges.slice(0, 100),
          pagination: { total_pages: 2 },
        }),
      });
      if (secondPage) {
        gate.requested.resolve();
        void gate.release.promise.then(send).catch(() => {});
      } else {
        void send();
      }
      return;
    }
    const token = req.headers()['private-token'];
    if (homeKeyboardOnly && requestUrl.pathname.endsWith('/api/v4/merge_requests') &&
        requestUrl.searchParams.get('scope') === 'created_by_me') {
      const params = requestUrl.searchParams;
      const page = Number(params.get('page'));
      const search = params.get('search')?.toLowerCase() ?? '';
      const iid = params.get('iids[]');
      const items = search || iid
        ? authoredReadiness.filter(row => iid ? String(row.iid) === iid : row.title.toLowerCase().includes(search))
        : authoredReadiness.slice((page - 1) * 4, page * 4);
      req.respond({
        status: params.get('with_merge_status_recheck') === 'true' ? 200 : 422,
        contentType: 'application/json',
        headers: { 'X-Next-Page': !search && !iid && page === 1 ? '2' : '' },
        body: JSON.stringify(items),
      });
      return;
    }
    if (homeKeyboardOnly && requestUrl.pathname.endsWith('/api/v4/user')) {
      void homeProfile.promise.then(() => req.respond({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify(route(url, req.postData(), token, req.method())),
      })).catch(() => {});
      return;
    }
    if (homeKeyboardOnly && requestUrl.pathname.endsWith('/api/v4/events')) {
      const userId = accountProfiles.get(token)?.id;
      const first = userId === currentUser.id;
      const pageNumber = requestUrl.searchParams.get('page');
      const ids = first ? (pageNumber === '1' ? [1, 2] : [3]) : [1];
      const now = new Date();
      const yesterday = new Date(now.getFullYear(), now.getMonth(), now.getDate() - 1, 12);
      const events = [
        { id: 1, created_at: now, project_id: 1, push_data: { ref: 'main' } },
        { id: 2, created_at: now, project_id: 1, action_name: 'merged', target_type: 'MergeRequest', target_iid: 1, target_title: 'Mock MR #1' },
        { id: 3, created_at: yesterday, project_id: 1, action_name: 'commented on', target_type: 'Note', note: { noteable_type: 'Issue', noteable_iid: 42 } },
      ];
      const send = () => req.respond({
        status: userId ? 200 : 401,
        contentType: 'application/json',
        headers: { 'X-Next-Page': first && pageNumber === '1' ? '2' : '' },
        body: JSON.stringify(ids.map(id => events[id - 1])),
      });
      if (homeActivityRefresh) {
        void homeActivityRefresh.promise.then(send).catch(() => {});
      } else if (first && pageNumber === '2') {
        void homeActivityHistory.promise.then(send).catch(() => {});
      } else {
        void send();
      }
      return;
    }
    if (requestUrl.pathname === videoAttachmentApiPath) {
      const allowed = accountProfiles.has(token);
      req.respond({
        status: allowed ? 200 : 401,
        contentType: allowed ? 'video/webm' : 'application/json',
        body: allowed ? videoAttachmentBytes : '{}',
      });
      return;
    }
    if (requestUrl.pathname.startsWith('/git-proxy/gitlab.mock/')) {
      const path = requestUrl.pathname.slice('/git-proxy/gitlab.mock'.length);
      const graphql = path === '/api/graphql' ? JSON.parse(req.postData() ?? '{}') : {};
      const environmentReply = environmentFixture.reply(path, req.method(), graphql.query, graphql.variables, requestUrl.searchParams);
      if (environmentReply) {
        req.respond({
          status: environmentReply.status ?? 200,
          contentType: 'application/json',
          headers: environmentReply.status === 302 ? { Location: '/users/sign_in' } : environmentReply.headers ?? {},
          body: JSON.stringify(environmentReply.data ?? null),
        });
        return;
      }
    }
    const fileCommits = commitPage(requestUrl);
    if (fileCommits) return req.respond(fileCommits);
    const commitListIid = requestUrl.pathname.match(/\/projects\/1\/merge_requests\/(\d+)\/commits$/)?.[1];
    const commits = mergeCommits.get(commitListIid);
    if (commits) {
      const page = Number(requestUrl.searchParams.get('page') ?? 1);
      mergeCommitReads.push([commitListIid, page]);
      req.respond({
        status: 200,
        contentType: 'application/json',
        headers: { 'X-Next-Page': page === 1 && commits.length > 2 ? '2' : '' },
        body: JSON.stringify(commits.slice((page - 1) * 2, page * 2)),
      });
      return;
    }
    if (requestUrl.pathname.endsWith('/projects/1/pipelines') &&
        requestUrl.searchParams.get('username') === currentUser.username &&
        requestUrl.searchParams.get('source') === pipeline.source) {
      const nextPage = requestUrl.searchParams.get('page') === '2' ? '' : '2';
      req.respond({
        status: 200,
        contentType: 'application/json',
        headers: { 'X-Next-Page': nextPage },
        body: JSON.stringify(route(url, req.postData(), token, req.method())),
      });
      return;
    }
    if (testMrMetadata && requestUrl.pathname.endsWith('/projects/1/labels') &&
        req.method() === 'GET' && !requestUrl.searchParams.has('search')) {
      const secondPage = requestUrl.searchParams.get('page') === '2';
      const labels = route(url, req.postData(), token, req.method());
      req.respond({
        status: 200,
        contentType: 'application/json',
        headers: { 'X-Next-Page': secondPage ? '' : '2' },
        body: JSON.stringify(secondPage ? labels.slice(4) : labels.slice(0, 4)),
      });
      return;
    }
    const awardPath = requestUrl.pathname.match(/\/projects\/(\d+)\/merge_requests\/(\d+)\/award_emoji(?:\/(\d+))?$/);
    if (awardPath) {
      const awards = awardPath[1] === '1' ? awardsByIid.get(Number(awardPath[2])) ?? [] : [];
      if (req.method() === 'POST') {
        const { name } = JSON.parse(req.postData());
        const award = { id: nextAwardId++, name, user: accountProfiles.get(token) };
        awards.push(award);
        req.respond({ status: 201, contentType: 'application/json', body: JSON.stringify(award) });
      } else if (req.method() === 'DELETE') {
        const index = awards.findIndex(award => award.id === Number(awardPath[3]) && award.user.id === accountProfiles.get(token)?.id);
        if (index >= 0) awards.splice(index, 1);
        req.respond({ status: index >= 0 ? 204 : 404 });
      } else {
        req.respond({ status: 200, contentType: 'application/json', body: JSON.stringify(awards) });
      }
      return;
    }
    if (requestUrl.pathname.endsWith('/merge_requests/169')) {
      openByLinkDetailRequests.push(requestUrl.pathname);
    }
    if (/\/merge_requests\/169\/(approvals|discussions)$/.test(requestUrl.pathname)) {
      void openByLinkSecondary.promise.then(() => {
        if (req.isInterceptResolutionHandled()) return;
        return req.respond({
          status: 200,
          contentType: 'application/json',
          body: JSON.stringify(route(url, req.postData(), token, req.method())),
        });
      }).catch(() => undefined);
      return;
    }
    const playedId = requestUrl.pathname.match(/\/projects\/1\/jobs\/(11\d+)\/play$/)?.[1];
    if (testDeploymentActions && playedId && req.method() === 'POST') {
      const id = Number(playedId);
      const job = deploymentJobs.find(item => item.id === id);
      playRequests.push(id);
      pendingPlayRequests.push(() => {
        startedDeploymentJobs.add(id);
        return req.respond({ status: 200, contentType: 'application/json', body: JSON.stringify({ ...job, status: 'running' }) });
      });
      return;
    }
    const traceJobId = requestUrl.pathname.match(/\/projects\/1\/jobs\/(\d+)\/trace$/)?.[1];
    if (traceJobId) {
      const body = traceJobId === '700'
        ? `\x1b[0Ksection_start:123:script\r\x1b[0KRunning script\r\n` +
          `\x1b[32mLog update ${++pipelineTraceRequests}\x1b[0m https://example.org/deploy\n` +
          'Build output\n'.repeat(32) +
          '\x1b[0Ksection_end:125:script\r\x1b[0K\nJob succeeded\n'
        : traceJobId === '701'
          ? 'Test output\n'.repeat(45) + 'Tests passed\n'
          : 'Tests passed\n';
      req.respond({ status: 200, contentType: 'text/plain', body });
      return;
    }
    if (requestUrl.pathname.includes('/uploads/avatars/')) {
      const account = accountProfiles.get(token);
      const permitted = account?.avatar_url && requestUrl.pathname.endsWith(`/uploads/avatars/${account.id}.png`);
      const image = account?.id === currentUser.id ? pngBefore : pngAfter;
      req.respond({ status: 200, contentType: 'image/png', body: permitted ? image : Buffer.alloc(0) });
      return;
    }
    if (isFileDiscussionPost(req)) {
      const { body, position } = JSON.parse(req.postData() ?? '{}');
      req.respond({
        status: 201,
        contentType: 'application/json',
        body: JSON.stringify({
          id: 'file-thread',
          individual_note: false,
          notes: [{ id: 1, body, position, author: user(1, 'Test User'), created_at: new Date().toISOString() }],
        }),
      });
      return;
    }
    const imagePath = requestUrl.pathname.match(/\/repository\/files\/([^/]+)\/raw$/)?.[1];
    const decodedPath = imagePath && decodeURIComponent(imagePath);
    if (decodedPath === guidePath) {
      req.respond({ status: 200, contentType: 'text/plain', body: guideText });
      return;
    }
    if (decodedPath === imageDocPath) {
      req.respond({ status: 200, contentType: 'text/plain', body: imageDocText });
      return;
    }
    if (imagePath === mermaidFilePath) {
      req.respond({ status: 200, contentType: 'text/plain', body: mermaidMarkdown });
      return;
    }
    if (markdownFallback && requestUrl.pathname.endsWith('/api/v4/markdown') &&
      JSON.parse(req.postData() ?? '{}').text === mermaidMarkdown) {
      expectHttpError(req.url(), 403);
      req.respond({ status: 403, contentType: 'application/json', body: '{}' });
      return;
    }
    if (imagePath && perfFixture?.rawFile) {
      const body = await perfFixture.rawFile(decodeURIComponent(imagePath), requestUrl.searchParams.get('ref'));
      if (body !== undefined) {
        await req.respond({ status: 200, contentType: 'text/plain', body });
        return;
      }
    }
    const docImage = decodedPath === 'packages/mf/docs/assets/nova-with-spectra.png' ||
      decodedPath === 'packages/mf/docs/assets/open-devtools.png' ||
      decodedPath === 'packages/mf/docs/assets/app-connect.png';
    const readmeImage = testReadmeImages && (
      requestUrl.pathname === '/git-proxy/gitlab.mock/api/v4/projects/1' + readmeImageUpload ||
      ['docs/assets/Screen shot.png', 'diagram.png', 'docs/start/logo.png'].includes(decodedPath)
    );
    if (docImage || readmeImage) {
      if (docImage && readmeImageGate) await readmeImageGate.promise;
      const allowed = accountProfiles.has(token) && (!imagePath || (
        requestUrl.searchParams.get('ref') === 'main' && requestUrl.searchParams.get('lfs') === 'true'
      ));
      req.respond({
        status: allowed ? 200 : 401,
        contentType: allowed ? 'image/png' : 'application/json',
        body: allowed ? pngBefore : '{}',
      });
      return;
    }
    const refRequest = requestUrl.pathname.match(/^\/git-proxy\/gitlab\.mock\/api\/v4\/projects\/1\/repository\/commits\/(draft%2F[^/]+)$/i);
    if (refRequest) {
      const match = decodeURIComponent(refRequest[1]) === 'draft/vk-one-shell';
      if (!match) expectHttpError(req.url(), 404);
      req.respond({
        status: match ? 200 : 404,
        contentType: 'application/json',
        body: JSON.stringify(match ? { id: 'a'.repeat(40) } : { message: 'Commit not found' }),
      });
      return;
    }
    if (imagePath && decodeURIComponent(imagePath) === generatedPath &&
        requestUrl.searchParams.get('ref') === 'previous-head-sha') {
      req.respond({ status: 200, contentType: 'text/plain', body: 'export const schemaVersion = 2;\n' });
      return;
    }
    if (navigationOnly && imagePath) {
      const body = navigationFile(decodeURIComponent(imagePath), requestUrl.searchParams.get('ref'));
      req.respond({ status: body === undefined ? 404 : 200, contentType: 'text/plain', body: body ?? '' });
      return;
    }
    if (imagePath && decodeURIComponent(imagePath) === tsxChange.new_path) {
      req.respond({ status: 200, contentType: 'text/plain', body: fileSource });
      return;
    }
    if (imagePath && decodeURIComponent(imagePath).startsWith('assets/')) {
      const key = `${requestUrl.searchParams.get('ref')}:${decodeURIComponent(imagePath)}`;
      imageRequests.push(key);
      const body = imageResponses.get(key) ?? previousImageResponses.get(key);
      req.respond({ status: body ? 200 : 404, contentType: 'application/octet-stream', body });
      return;
    }
    req.respond({
      status: 200,
      contentType: 'application/json',
      body: JSON.stringify(route(url, req.postData(), token, req.method()) ?? []),
    });
  } else {
    req.continue();
  }
});

if (filesOnly) {
  try {
    const query = new URLSearchParams({ branch: 'main', file: guidePath });
    await page.goto(BASE + '/repository/1/files?' + query, { waitUntil: 'domcontentloaded' });
    const readmeImage = '.repository-file-content img[alt="MF DevTools"]';
    const readmeLink = '.repository-file-content .gitlab-markdown a:not(.no-attachment-icon)';
    const waitForReadmeImage = () => page.waitForFunction(selector => {
      const image = document.querySelector(selector);
      return image?.src.startsWith('blob:') && image.complete && image.naturalWidth > 0;
    }, { timeout: 10000 }, readmeImage);
    await waitForReadmeImage();
    await page.click(readmeImage);
    await page.waitForFunction(() => {
      const params = new URLSearchParams(location.search);
      const image = document.querySelector('.repository-file-content img');
      return params.get('file') === 'packages/mf/docs/assets/nova-with-spectra.png' &&
        params.get('branch') === 'main' && image?.alt === 'nova-with-spectra.png' && image.naturalWidth > 0;
    }, { timeout: 8000 });
    check('Files loads the nested README screenshot and opens it on the same branch', true);
    readmeImageGate = Promise.withResolvers();
    let pending;
    try {
      await page.goBack();
      await page.waitForSelector(readmeLink, { visible: true });
      pending = await page.evaluate((image, link) => {
        const img = document.querySelector(image);
        const rect = img.getBoundingClientRect();
        return { width: rect.width, height: rect.height, loaded: img.naturalWidth,
          top: document.querySelector(link).getBoundingClientRect().top };
      }, readmeImage, readmeLink);
    } finally {
      readmeImageGate.resolve();
      readmeImageGate = undefined;
    }
    await waitForReadmeImage();
    check('Files preserves link position while reloading a private Markdown image',
      await page.evaluate((image, link, before) => {
        const img = document.querySelector(image);
        const rect = img.getBoundingClientRect();
        return !before.loaded && before.width === rect.width && before.height === rect.height &&
          !img.style.opacity && Math.abs(document.querySelector(link).getBoundingClientRect().top - before.top) <= 1;
      }, readmeImage, readmeLink, pending), JSON.stringify(pending));
    await page.locator(readmeLink).click();
    await page.waitForFunction(path => {
      const params = new URLSearchParams(location.search);
      const heading = document.getElementById('user-content-новый-микрофронт');
      return params.get('file') === path && params.get('anchor') === 'новый-микрофронт' &&
        heading && heading.getBoundingClientRect().bottom <= innerHeight;
    }, { timeout: 8000 }, imageDocPath);
    check('Markdown opens nested files at the requested Cyrillic heading inside GitHome', true);
    await page.waitForFunction(() =>
      ['DevTools', 'Connect'].every(alt => {
        const image = document.querySelector(`.repository-file-content img[alt="${alt}"]`);
        return image?.src.startsWith('blob:') && image.complete && image.naturalWidth > 0;
      }), { timeout: 10000 });
    check('Files loads private images relative to the Markdown document', true);
    await page.click('.repository-file-content .gitlab-markdown a');
    await page.waitForFunction(() => document.getElementById('start')?.getBoundingClientRect().top >= 0,
      { timeout: 5000 });
    check('Local heading links scroll within the Markdown file', true);
    await checkRemoteFiles({ page, check });
    await checkFileMermaid({ page, base: BASE, check, useMarkdownFallback: value => { markdownFallback = value; } });
    await checkFilesTree({ page, base: BASE, check, filePath: tsxChange.new_path });
    await checkRepositoryPalette({ page, base: BASE, check, filePath: tsxChange.new_path });
    await checkFileFind({ page, base: BASE, check, filePath: tsxChange.new_path });
    await checkFilesCommits({ page, base: BASE, check });
    check('Files has no unhandled page errors', pageErrors.length === 0, pageErrors.join('\n'));
  } finally {
    await browser.close();
  }
  process.exit(failures.length ? 1 : 0);
}

if (paletteOnly) {
  try {
    await page.setViewport({ width: 1280, height: 900 });
    await page.goto(`${BASE}/repository/1/merge-requests/159`, { waitUntil: 'domcontentloaded' });
    await page.waitForSelector('main h1', { timeout: 10000 });
    await page.goto(`${BASE}/repository/1/files`, { waitUntil: 'domcontentloaded' });
    await page.waitForSelector('.workbench-sections', { timeout: 10000 });
    await checkPalette();
    await checkGitLabProjectLink();
    check('palette has no runtime errors', !pageErrors.length, pageErrors.join(', '));
  } finally {
    await browser.close();
  }
  process.exit(failures.length ? 1 : 0);
}

const checkMrListReactions = async (width) => {
  const expected = [
    [['Лайк: 3', '👍3'], ['Дизлайк: 1', '👎1']],
    [['Лайк: 2', '👍2']],
    [['Дизлайк: 1', '👎1']],
    [],
  ];
  await page.waitForFunction((expected) => {
    const reactions = [1, 2, 3, 4].map(iid => {
      const row = document.querySelector(`main button[aria-label^="Открыть !${iid} "]`);
      const summary = document.getElementById(row?.getAttribute('aria-describedby') ?? '');
      return summary && [...summary.querySelectorAll('[title]')]
        .filter(badge => /^(Лайк|Дизлайк):/.test(badge.title))
        .map(badge => [badge.title, [...badge.querySelectorAll('[aria-hidden]')]
          .map(part => part.textContent).join('')]);
    });
    return JSON.stringify(reactions) === JSON.stringify(expected);
  }, { timeout: 5000 }, expected);
  check(`MR rows show actual nonzero reactions at ${width}px despite stale or missing list counters`, true);
};

const runMergeDialog = async () => {
  try {
    await checkMergeDialog({ page, browser, base: BASE, check, screenshotDir, mock: {
      optionReads: mergeOptionReads,
      holdOptions: promise => { mergeOptionGate = promise; },
      commitReads: mergeCommitReads,
      inputs: mergeInputs,
      cancelInputs: cancelMergeInputs,
      state: iid => mergeRuns.get(iid).state,
      setMergeRejection: reason => { mergeRejection = reason; },
      deferMergeCompletion: defer => { deferMergeCompletion = defer; },
      finishMerge: iid => { mergeRuns.get(iid).state = 'merged'; },
      setOptionRejection: reason => { mergeOptionRejection = reason; },
    } });
  } catch (error) {
    check('merging in GitHome', false, error.stack ?? String(error));
  }
};

if (mrMetadataOnly) {
  try {
    await checkMrMetadata();
    check('MR metadata has no unhandled page errors', pageErrors.length === 0, pageErrors.join('\n'));
  } finally {
    await browser.close();
  }
  process.exit(failures.length ? 1 : 0);
}

if (mergeDialogOnly) {
  try {
    await runMergeDialog();
    check('merge dialog has no page or console errors', !pageErrors.length && !consoleErrors.length,
      [...pageErrors, ...consoleErrors].join('\n'));
  } finally {
    await browser.close();
  }
  process.exit(failures.length ? 1 : 0);
}

if (mrListReactionsOnly) {
  try {
    await page.goto(`${BASE}/repository/1/merge-requests`, { waitUntil: 'domcontentloaded' });
    for (const width of [1280, 320]) {
      await page.setViewport({ width, height: 800 });
      await checkMrListReactions(width);
    }
    await page.setViewport({ width: 320, height: 540, isMobile: true, hasTouch: true });
    const filters = '[role="group"]:has(> [data-mr-list-filter])';
    const waitForCounts = (opened = '6', mine = '3') => page.waitForFunction((opened, mine) =>
      document.querySelector('[data-mr-list-filter="opened"] [data-mr-list-count]')?.textContent === opened &&
      document.querySelector('[data-mr-list-filter="mine"] [data-mr-list-count]')?.textContent === mine,
    { timeout: 5000 }, opened, mine);
    await page.waitForSelector(filters, { visible: true });
    await waitForCounts();
    const layout = await page.$eval(filters, group => {
      const buttons = [...group.querySelectorAll('[data-mr-list-filter]')];
      const { left, right, top, height } = group.getBoundingClientRect();
      return {
        from: Math.floor(right - 8),
        to: Math.ceil(left + 8),
        y: Math.round(top + height / 2),
        singleRow: buttons.length === 5 && buttons.every(button => button.offsetTop === buttons[0].offsetTop),
        overflowsInside: group.scrollWidth > group.clientWidth && document.documentElement.scrollWidth <= innerWidth,
      };
    });
    check('MR filters stay on one row and scroll without widening the page', layout.singleRow && layout.overflowsInside);

    const waitForFilter = (state, index) => page.waitForFunction((selector, expected, active) =>
      location.pathname === '/repository/1/merge-requests' &&
      new URLSearchParams(location.search).get('state') === expected &&
      document.querySelector(selector)?.children[active]?.getAttribute('aria-pressed') === 'true',
      { timeout: 5000 }, filters, state, index);
    const firstRow = 'main [data-mr-list-rows] > li:first-child > button';
    await page.waitForSelector(firstRow, { visible: true });
    const rowY = await page.$eval(firstRow, row => {
      const { top, height } = row.getBoundingClientRect();
      return Math.round(top + height / 2);
    });
    await swipe(page, layout.from, rowY, layout.to, rowY);
    await waitForFilter('mine', 1);
    check('swiping over a merge request switches tabs without opening the row', true);

    await swipe(page, layout.from, layout.y, layout.to, layout.y);
    await waitForFilter('merged', 2);
    await swipe(page, layout.from, layout.y, layout.to, layout.y);
    await waitForFilter('closed', 3);
    await waitForCounts();
    check('open and authored MR counts stay visible when switching tabs', true);
    await swipe(page, layout.from, layout.y, layout.to, layout.y);
    await waitForFilter('all', 4);
    check('the selected tab is brought into view', await page.$eval(filters, group =>
      group.scrollLeft > 0 &&
      group.lastElementChild.getBoundingClientRect().right <= group.getBoundingClientRect().right + 1));
    await swipe(page, layout.to, layout.y, layout.from, layout.y);
    await waitForFilter('closed', 3);
    await swipe(page, layout.to, layout.y, layout.from, layout.y);
    await waitForFilter('merged', 2);
    await swipe(page, layout.to, layout.y, layout.from, layout.y);
    await waitForFilter('mine', 1);
    await swipe(page, layout.to, layout.y, layout.from, layout.y);
    await waitForFilter(null, 0);
    check('swiping the tab strip changes one filter per gesture in both directions', true);

    await page.waitForSelector(firstRow, { visible: true });
    await page.evaluate(() => window.scrollTo({ top: 0, behavior: 'instant' }));
    const scrollX = Math.round((layout.from + layout.to) / 2);
    await swipe(page, scrollX, 450, scrollX, 260);
    await page.waitForFunction(() => scrollY > 0, { timeout: 5000 });
    await waitForFilter(null, 0);
    check('vertical swipes still scroll the list without changing tabs', true);
    await page.type('main form[role="search"] input', '!2');
    await waitForCounts('1', '0');
    check('search updates both MR counts, including zero for the inactive tab', true);

    await page.setViewport({ width: 1280, height: 800 });
    await page.locator('.workbench-command').click();
    await page.waitForSelector('dialog[open][aria-labelledby="command-palette-title"]');
    const filteredList = page.waitForRequest(request => {
      const url = new URL(request.url());
      return url.pathname.endsWith('/api/v4/projects/1/merge_requests') &&
        url.searchParams.get('state') === 'all' &&
        url.searchParams.getAll('assignee_username[]').join(',') === 'alice' &&
        url.searchParams.get('search') === 'fix menu';
    }, { timeout: 5000 });
    await page.keyboard.type('https://gitlab.mock/group/alpha/-/merge_requests?state=all&assignee_username%5B%5D=alice&search=fix+menu');
    await page.keyboard.press('Enter');
    await filteredList;
    await page.waitForFunction(() => location.pathname === '/repository/1/merge-requests' &&
      document.querySelector('main form[role="search"] input')?.value === 'fix menu', { timeout: 5000 });
    check('the project MR list opens from a GitLab link and applies the assignee and search', true);
    check('MR list reaction check has no unhandled page errors', pageErrors.length === 0, pageErrors.join('\n'));
  } catch (error) {
    check('MR list reactions', false, [error.stack ?? String(error), ...pageErrors, ...consoleErrors].join('\n'));
  } finally {
    await browser.close();
  }
  process.exit(failures.length ? 1 : 0);
}

if (repositoryOverviewOnly) {
  try {
    const overview = `${BASE}/repository/1`;
    const mrs = 'main aside section:first-child';
    const pipelines = 'main aside section:last-child';
    await page.setViewport({ width: 1280, height: 800 });
    await page.goto(overview, { waitUntil: 'domcontentloaded' });
    await page.waitForSelector(`${pipelines} li:nth-child(3)`);
    await page.waitForSelector(`${mrs} li:nth-child(5)`);
    const sidebarCount = '.workbench-section-count';
    const expectSidebarCount = async (expected) => {
      await page.waitForFunction((selector, value) =>
        document.querySelector(selector)?.textContent === value, {}, sidebarCount, expected);
    };
    await expectSidebarCount('6');
    check('sidebar counts only open MRs, including drafts', true);
    const ids = selector => page.$$eval(`${selector} li`, rows =>
      rows.map(row => row.querySelector('span.shrink-0.font-mono')?.textContent));
    check('overview shows the five freshest open MRs', String(await ids(mrs)) === '!11,!5,!4,!3,!2');
    check('overview shows the three latest pipelines', String(await ids(pipelines)) === '#4821,#4819,#4818');
    const firstMr = `${mrs} li:first-child .home-request-row`;
    await page.waitForFunction(selector => {
      const row = document.querySelector(selector);
      const statuses = row?.querySelector('.home-request-statuses');
      return row?.querySelector('.home-request-icon') && row.querySelector('time[datetime]') &&
        row.textContent.includes('feature/11 → main') && statuses?.textContent.includes('Черновик') &&
        statuses.textContent.includes('Не решено · 2');
    }, { timeout: 5000 }, firstMr);
    check('overview MR rows show the home layout, branch, date, draft and discussion status', true);

    const boxes = () => page.evaluate(() => {
      const readme = document.querySelector('main article').getBoundingClientRect();
      const activity = document.querySelector('main aside').getBoundingClientRect();
      return { x: activity.left - readme.right, y: activity.top - readme.bottom, right: activity.right };
    });
    await page.waitForSelector('main article');
    check('overview activity is to the right of the README on desktop', (await boxes()).x > 0);
    check('overview card headers and dividers align', await page.evaluate(() => {
      const readme = document.querySelector('main article > header').getBoundingClientRect();
      const activity = document.querySelector('main aside section:first-child > header').getBoundingClientRect();
      return readme.top === activity.top && readme.height === activity.height &&
        readme.bottom === activity.bottom;
    }));
    await page.setViewport({ width: 1920, height: 800 });
    check('overview uses all available width on wide screens', await page.$eval('main > section', element => {
      const main = element.parentElement;
      const style = getComputedStyle(main);
      const available = main.clientWidth - parseFloat(style.paddingLeft) - parseFloat(style.paddingRight);
      return available > 1440 && Math.abs(element.getBoundingClientRect().width - available) < 1;
    }));
    const rowGrid = () => page.$eval(firstMr, row => getComputedStyle(row).gridTemplateAreas);
    check('overview puts MR badges beside the title in a wide column', await rowGrid() === '"icon content statuses chevron"');
    await page.setViewport({ width: 360, height: 800 });
    const narrow = await boxes();
    check('overview activity stacks below README on mobile without overflowing', narrow.y > 0 && narrow.right <= 360);
    check('overview moves MR badges below the title in a narrow column', (await rowGrid()).includes('. statuses statuses'));
    await page.setViewport({ width: 1280, height: 800 });

    const overviewUrl = page.url();
    const authorTrigger = `${firstMr} button[aria-haspopup="dialog"]`;
    await page.click(authorTrigger);
    await page.waitForFunction(() =>
      document.querySelector('[role="dialog"][aria-label="Профиль пользователя"] h2')?.textContent.trim() === 'Test User');
    check('the MR author on the project overview opens a popover without navigation', page.url() === overviewUrl);
    await page.keyboard.press('Escape');
    await page.waitForSelector('[role="dialog"][aria-label="Профиль пользователя"]', { hidden: true });
    await page.click(`${mrs} li:first-child button.home-request-open`);
    await page.waitForFunction(() => location.pathname === '/repository/1/merge-requests/11');
    const mrUrl = page.url();
    const headerUsers = 'header[aria-label="Сводка merge request"] button[aria-haspopup="dialog"]';
    const profilePopover = '[role="dialog"][aria-label="Профиль пользователя"]';
    const findUser = async name => (await page.waitForFunction((selector, name) =>
      [...document.querySelectorAll(selector)].find(button => button.textContent.trim() === name && button.getClientRects().length),
    { timeout: 5000 }, headerUsers, name)).asElement();
    const author = await findUser(currentUser.name);
    const assignee = await findUser(secondUser.name);
    await author.focus();
    await page.keyboard.press('Enter');
    const username = async () => {
      const handle = await page.waitForFunction(selector =>
        document.querySelector(`${selector} article header p`)?.textContent, { timeout: 5000 }, profilePopover);
      return handle.jsonValue();
    };
    const authorUsername = await username();
    await page.keyboard.press('Escape');
    await page.waitForSelector(profilePopover, { hidden: true });
    await assignee.click();
    const assigneeUsername = await username();
    check('MR author and assignee open their own cards without leaving the MR',
      page.url() === mrUrl &&
      authorUsername === `@${currentUser.username}` &&
      assigneeUsername === `@${secondUser.username}`, JSON.stringify({ mrUrl, actualUrl: page.url(), authorUsername, assigneeUsername }));
    await page.keyboard.press('Escape');
    await page.waitForSelector(profilePopover, { hidden: true });
    await page.goto(overview, { waitUntil: 'domcontentloaded' });
    await page.waitForSelector(`${mrs} li:first-child button.home-request-open`);
    await page.click(`${mrs} button[aria-describedby]`);
    await page.waitForFunction(() => location.pathname === '/repository/1/merge-requests');
    check('MR row opens details and More opens the MR list', true);

    await page.goto(overview, { waitUntil: 'domcontentloaded' });
    await page.waitForSelector(`${pipelines} li:first-child button`);
    await page.click(`${pipelines} li:first-child button`);
    await page.waitForFunction(() => location.pathname === '/repository/1/pipelines' &&
      new URLSearchParams(location.search).get('pipeline') === '4821');
    await page.goto(overview, { waitUntil: 'domcontentloaded' });
    await page.waitForSelector(`${pipelines} li:first-child button`);
    await page.click(`${pipelines} button[aria-describedby]`);
    await page.waitForFunction(() => location.pathname === '/repository/1/pipelines' &&
      !new URLSearchParams(location.search).has('pipeline'));
    check('pipeline row opens details and More opens the pipeline list', true);

    await page.goto(`${BASE}/repository/2/merge-requests`, { waitUntil: 'domcontentloaded' });
    await expectSidebarCount('9+');
    await page.setViewport({ width: 360, height: 800 });
    await page.waitForSelector(sidebarCount, { visible: true });
    check('sidebar caps the MR count at 9+ and shows it on mobile', true);
    await page.goto(`${BASE}/repository/3/merge-requests`, { waitUntil: 'domcontentloaded' });
    await expectSidebarCount('0');
    check('sidebar shows zero open MRs', true);
  } catch (error) {
    check('repository overview', false, error.stack ?? String(error));
  } finally {
    check('repository overview has no unhandled page errors', pageErrors.length === 0, pageErrors.join('\n'));
    await browser.close();
  }
  process.exit(failures.length ? 1 : 0);
}

if (homeKeyboardOnly || groupTreeOnly) {
  try {
    if (homeKeyboardOnly) {
      await page.goto(`${BASE}/`, { waitUntil: 'domcontentloaded' });
      try {
        await page.waitForSelector('.home-activity-preview [data-level="2"]', { timeout: 8000 });
        check('home activity starts without waiting for the GitLab profile', true);
      } finally {
        homeProfile.resolve();
      }
      await checkHomeKeyboard({ page, check });
      await checkHomeMergeReadiness({ page, check, screenshotDir });
      await checkHomeActivity({
        page, check, currentUser, secondUser, releaseHistory: homeActivityHistory.resolve,
        pauseRefresh: () => {
          homeActivityRefresh = Promise.withResolvers();
          return () => {
            homeActivityRefresh.resolve();
            homeActivityRefresh = undefined;
          };
        },
      });
    }
    if (groupTreeOnly) {
      await checkGroupTreeColumns({ page, base: BASE, check });
      await checkGroupTreeKeyboard({ page, base: BASE, check });
    }
    check('dashboard or group tree has no unhandled page errors', pageErrors.length === 0, pageErrors.join('\n'));
  } finally {
    await browser.close();
  }
  process.exit(failures.length ? 1 : 0);
}

if (pipelineEnvironmentsOnly) {
  try {
    await checkPipelineEnvironments({ page, base: BASE, check, fixture: environmentFixture, screenshotDir });
    check('pipeline environments have no unhandled page errors', pageErrors.length === 0, pageErrors.join('\n'));
  } catch (error) {
    check('pipeline environments and deployment history', false, String(error));
  } finally {
    await browser.close();
  }
  process.exit(failures.length ? 1 : 0);
}

if (jobDiscussionOnly) {
  try {
    await page.evaluateOnNewDocument(() => {
      localStorage.setItem('githome:codex-enabled', 'true');
      window.githomeAi = {
        status: async () => ({ installed: true, loggedIn: true }),
        models: async () => [],
        subscribe: () => () => {},
        cancel: async () => {},
        run: async (request) => {
          window.jobDiscussionRequest = request;
          return { status: 'ok', threadId: 'job-chat', text: 'Разбор лога готов' };
        },
      };
    });
    await checkJobDiscussion();
    check('job discussion has no unhandled page errors', pageErrors.length === 0, pageErrors.join('\n'));
  } catch (error) {
    check('AI job log discussion', false, error.stack ?? String(error));
  } finally {
    await browser.close();
  }
  process.exit(failures.length ? 1 : 0);
}

if (jobTraceOnly) {
  try {
    await checkPipelineJobTrace();
    check('job trace has no unhandled page errors', pageErrors.length === 0, pageErrors.join('\n'));
  } catch (error) {
    check('pipeline dialog and job trace', false, error.stack ?? String(error));
  } finally {
    await browser.close();
  }
  process.exit(failures.length ? 1 : 0);
}

if (pipelineParityOnly) {
  try {
    await checkPipelineParity({ page, base: BASE, check, fixture: pipelineParityFixture });
    check('pipeline parity has no unhandled page errors', pageErrors.length === 0, pageErrors.join('\n'));
  } finally {
    await browser.close();
  }
  process.exit(failures.length ? 1 : 0);
}

if (pipelineKeyboardOnly) {
  try {
    await checkPipelineKeyboard({ page, base: BASE, check });
    check('pipeline list has no unhandled page errors', pageErrors.length === 0, pageErrors.join('\n'));
  } finally {
    await browser.close();
  }
  process.exit(failures.length ? 1 : 0);
}

if (reviewPerf) {
  try {
    const { runReviewPerf } = await import('./browser/review-perf.mjs');
    await runReviewPerf({ page, base: BASE, setFixture: (fixture) => { perfFixture = fixture; } });
    if (pageErrors.length) throw new Error(pageErrors.join('\n'));
  } finally {
    await browser.close();
  }
  process.exit(0);
}

// Only scenarios that assert GitLab note writes opt into publishing review activity.
let syncSetup;
const enableReviewNoteSync = async () => {
  syncSetup = await page.evaluateOnNewDocument((origin, id, gitlabUrl) => {
    if (location.origin === origin && location.pathname === '/repository/1/merge-requests/157') {
      localStorage.setItem('githome:gitlab-review-sync', JSON.stringify([[id, gitlabUrl, null]]));
    }
  }, new URL(BASE).origin, primaryConnection.id, primaryConnection.gitlabUrl);
};
const disableReviewNoteSync = async () => {
  if (!syncSetup) return;
  await page.removeScriptToEvaluateOnNewDocument(syncSetup.identifier);
  syncSetup = undefined;
  await page.evaluate(origin => {
    if (location.origin === origin) localStorage.removeItem('githome:gitlab-review-sync');
  }, new URL(BASE).origin);
};

const runAutoReviewComments = async () => {
  const viewport = page.viewport();
  await resetSnapshots();
  await enableReviewNoteSync();
  const previousDiscussionCount = sourceReviewDiscussions.length;
  const previousReviewWriteCount = reviewWrites.length;
  const previousReviewNote = reviewNote;
  const previousCommentsEnabled = reviewCommentsEnabled;
  reviewNote = undefined;
  reviewCommentsEnabled = true;
  try {
    await page.setViewport({ width: 1280, height: 1050 });
    await checkAutoReviewComments({
      page, check, mrUrl: `${BASE}/repository/1/merge-requests/157`,
      change: tsxChange, otherChange: generatedChange, getReviewBody: () => reviewNote?.body,
    });
  } catch (error) {
    check('commenting with automatic diff review', false, error.stack ?? String(error));
  } finally {
    // Unload the MR before its pending activity save can overwrite the restored note.
    await disableReviewNoteSync();
    await page.goto('about:blank');
    sourceReviewDiscussions.length = previousDiscussionCount;
    reviewWrites.length = previousReviewWriteCount;
    reviewCommentsEnabled = previousCommentsEnabled;
    reviewNote = previousReviewNote;
    await page.setViewport(viewport);
  }
};

if (autoReviewCommentsOnly) {
  try {
    await runAutoReviewComments();
    check('auto-review comments have no unhandled page errors', pageErrors.length === 0, pageErrors.join('\n'));
  } finally {
    await browser.close();
  }
  process.exit(failures.length ? 1 : 0);
}

function sleep(ms) {
  return new Promise(resolve => setTimeout(resolve, ms));
}

if (reviewCardOnly) {
  try {
    testMrMetadata = true;
    approvalsByIid.set(11, { approvals_required: 1, approvals_left: 1, approved_by: [] });
    for (const [width, height, mobile] of [[320, 780, true], [390, 780, true], [915, 420, true], [1440, 900, false]]) {
      await page.setViewport({ width, height, isMobile: mobile, hasTouch: mobile });
      await page.goto(`${BASE}/repository/1/merge-requests/11`, { waitUntil: 'domcontentloaded' });
      const card = '.mr-review[data-tone="pending"]';
      await page.waitForSelector(`${card} .mr-review-people button`, { visible: true });
      const layout = await page.$eval(card, card => {
        const icon = card.querySelector('.mr-review-icon').getBoundingClientRect();
        const progress = card.querySelector('progress');
        const bar = progress.getBoundingClientRect();
        const count = progress.previousElementSibling.getBoundingClientRect();
        const opener = card.querySelector('.mr-review-people button').getBoundingClientRect();
        const labels = document.querySelector('.mr-context-details section').getBoundingClientRect();
        const bounds = card.getBoundingClientRect();
        const inlineProgress = Math.abs(bar.top + bar.height / 2 - count.top - count.height / 2) < 1;
        return {
          overflows: card.scrollWidth > card.clientWidth,
          empty: card.querySelector('.mr-review-people').textContent.includes('Нет ревьюеров'),
          pickerHeight: opener.height,
          iconWidth: icon.width,
          inlineProgress,
          labelGap: labels.top - bounds.bottom,
        };
      });
      const { overflows, empty, pickerHeight, iconWidth, inlineProgress, labelGap } = layout;
      const fits = !overflows && empty && pickerHeight >= 32 &&
        (mobile ? iconWidth === 32 && inlineProgress && labelGap >= 8 : iconWidth === 44);
      check(`draft review card fits at ${width}×${height}`, fits, fits ? '' : JSON.stringify(layout));
      if (width === 320) {
        await page.tap(`${card} .mr-review-people button`);
        await page.waitForSelector('.mr-reviewer-popup', { visible: true });
        check('the reviewer picker fits on the narrowest screen', await page.$eval('.mr-reviewer-popup', popup => {
          const { left, right } = popup.getBoundingClientRect();
          return left >= 0 && right <= innerWidth;
        }));
      }
    }
    approvalsByIid.set(4, { approvals_required: 0, approved_by: [], user_can_approve: true });
    for (const width of [320, 390]) {
      await page.setViewport({ width, height: 780, isMobile: true, hasTouch: true });
      await page.goto(`${BASE}/repository/1/merge-requests/4`, { waitUntil: 'domcontentloaded' });
      await page.waitForSelector('.mr-header-diff-stats');
      check(`partial diff displays both counts without ellipses at ${width}px`,
        await page.$eval('.mr-header-diff-stats', stats => {
          const labels = [...stats.querySelectorAll(':scope > span')].map(span => span.textContent);
          return labels.join(' | ') === '39 файлов | +741 | −71 | Неполный дифф' &&
            stats.scrollWidth <= stats.clientWidth && stats.getBoundingClientRect().right <= innerWidth;
        }));
      await page.waitForSelector('.mr-review-people button', { visible: true });
      await page.waitForSelector('.mr-review-actions button[data-primary]', { visible: true });
      const layout = await page.$eval('.mr-review', card => {
        const people = card.querySelector('.mr-review-people').getBoundingClientRect();
        const buttons = [...card.querySelectorAll('.mr-review-actions button')].map(button => button.getBoundingClientRect());
        return {
          peopleHeight: people.height,
          cardHeight: card.getBoundingClientRect().height,
          touchTargets: buttons.length === 2 && buttons.every(button => button.height >= 40),
          inlineActions: buttons.length === 2 && buttons[0].top === buttons[1].top,
        };
      });
      const compact = layout.peopleHeight <= 46 && layout.cardHeight <= 155 && layout.touchTargets && layout.inlineActions;
      check(`active review with no reviewers is compact at ${width}px`, compact, JSON.stringify(layout));
    }
    await page.setViewport({ width: 1710, height: 900 });
    const approve = '.mr-review-actions button[data-primary]:enabled';
    await page.waitForSelector(approve, { visible: true });
    const checkReviewActions = async state => {
      await page.evaluate(() => document.fonts.ready);
      check(`${state} review actions fit in one row in the desktop sidebar`,
        await page.$eval('.mr-review-actions', actions => {
          const buttons = [...actions.querySelectorAll('button')];
          return buttons.length === 2 && buttons[0].offsetTop === buttons[1].offsetTop &&
            actions.scrollWidth <= actions.clientWidth && buttons.every(button =>
              button.scrollWidth <= button.clientWidth &&
              [...button.querySelectorAll('span')].every(label => label.scrollWidth <= label.clientWidth));
        }));
    };
    await checkReviewActions('pending');
    approvalsByIid.set(4, completeApproval);
    await page.click(approve);
    await page.waitForSelector('.mr-review[data-tone="success"] .mr-review-actions[aria-busy="false"]');
    await checkReviewActions('approved');
    check('review card has no unhandled page errors', pageErrors.length === 0, pageErrors.join('\n'));
  } catch (error) {
    check('responsive review card', false, error.stack ?? String(error));
  } finally {
    await browser.close();
  }
  process.exit(failures.length ? 1 : 0);
}

const diffFindBar = '.git-diff-find-bar';
const diffFindInput = `${diffFindBar} input`;
const diffFindStatus = `${diffFindBar} [role="status"]`;
const openDiffFind = async () => {
  await page.keyboard.down('Control');
  await page.keyboard.press('f');
  await page.keyboard.up('Control');
  await page.waitForFunction(selector => document.activeElement === document.querySelector(selector),
    { timeout: 5000 }, diffFindInput);
};
const waitForDiffFindStatus = text => page.waitForFunction(
  (selector, text) => document.querySelector(selector)?.textContent === text,
  { timeout: 8000 }, diffFindStatus, text,
);
const waitForDiffSearchLine = target => page.waitForFunction(selector => {
  const item = document.querySelector(selector);
  const rect = item?.getBoundingClientRect();
  return item?.textContent.includes('virtualSearchTarget') && rect.top > 0 && rect.bottom < innerHeight;
}, { timeout: 6000 }, target);
const checkLongDiffSearch = async () => {
  const viewport = '.diff-viewport';
  await page.waitForSelector(`${viewport} [data-index="0"]`);
  const target = `${viewport} [data-index="166"]`;
  check('long diff initially mounts only nearby lines', !(await page.$(target)));
  await openDiffFind();
  const samples = await page.$eval(diffFindInput, async (input, selector) => {
    const measure = () => ({ width: input.getBoundingClientRect().width, y: window.scrollY });
    const setQuery = value => {
      Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value').set.call(input, value);
      input.dispatchEvent(new InputEvent('input', { bubbles: true, data: value }));
    };
    const status = document.querySelector(selector);
    const statuses = [];
    const observer = new MutationObserver(() => statuses.push(status.textContent));
    observer.observe(status, { childList: true, subtree: true, characterData: true });

    const empty = measure();
    setQuery('virtualSearchTarge');
    // Give the search work a frame to run, without waiting out the typing pause.
    await new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(resolve)));
    const typing = measure();
    setQuery('virtualSearchTarget');
    observer.disconnect();
    return { empty, typing, statuses };
  }, diffFindStatus);
  check('typing a query does not immediately scroll the diff', samples.empty.y === samples.typing.y);
  check('a pending diff search does not report no matches',
    samples.statuses.includes('Ищем...') && !samples.statuses.includes('Нет совпадений'));
  await waitForDiffFindStatus('1 / 1');
  await waitForDiffSearchLine(target);
  check('diff search scrolls to a line outside the mounted range after a pause', true);
  const widthWithMatch = await page.$eval(diffFindInput, input => input.getBoundingClientRect().width);

  await page.$eval(diffFindInput, input => input.select());
  await page.keyboard.type('no-matching-diff-text');
  await waitForDiffFindStatus('Нет совпадений');
  const widthWithoutMatch = await page.$eval(diffFindInput, input => input.getBoundingClientRect().width);
  check('the diff search field keeps its width with no query, a match, and no matches',
    [samples.typing.width, widthWithMatch, widthWithoutMatch].every(width =>
      Math.abs(width - samples.empty.width) < 1));
  await page.keyboard.press('Escape');
  await page.waitForSelector(diffFindBar, { hidden: true });
  return target;
};

const checkProgressiveDiffs = async () => {
  progressiveDiffGate = {
    requested: Promise.withResolvers(),
    release: Promise.withResolvers(),
  };
  try {
    await page.setViewport({ width: 1280, height: 800 });
    await page.goto(`${BASE}/repository/1/merge-requests/155`, { waitUntil: 'domcontentloaded' });
    const tree = '.changes-file-tree';
    await page.waitForSelector(`${tree} [data-changes-file-id]`, { timeout: 6000 });
    await Promise.race([
      progressiveDiffGate.requested.promise,
      sleep(5000).then(() => { throw new Error('GitLab did not request the second diff page'); }),
    ]);
    check('the first 100 files and diffs are usable while GitLab is still sending the rest',
      await page.$eval(`${tree} .changes-file-tree__header .changes-file-tree__count`, el => el.textContent.trim()) === '100' &&
      await page.$$eval('.git-diff > article', files => files.length) === 100);
    const headerStats = '.mr-header-diff-stats';
    await page.waitForSelector(headerStats);
    check('MR header shows GitLab totals before the remaining patches load',
      await page.$eval(headerStats, el =>
        [...el.querySelectorAll('span')].map(span => span.textContent).join(' ') === '608 файлов +6322 −7065'));

    const firstDiff = '.mr-overview-changes .git-diff > article:first-of-type';
    await page.$eval(firstDiff, article => article.scrollIntoView({ block: 'start' }));
    await page.waitForSelector(`${firstDiff} .git-diff-file-header`);
    check('the diff section covers the sticky review card, including the right gutter',
      await page.$eval(firstDiff, article => {
        const changes = article.closest('.mr-overview-changes');
        const card = document.querySelector('.mr-context-panel .mr-review').getBoundingClientRect();
        const diff = article.getBoundingClientRect();
        const header = article.querySelector('.git-diff-file-header').getBoundingClientRect();
        const left = Math.max(card.left, diff.left);
        const right = Math.min(card.right, diff.right, innerWidth);
        const top = Math.max(card.top, header.bottom);
        const bottom = Math.min(card.bottom, diff.bottom, innerHeight);
        const y = (top + bottom) / 2;
        const gutterX = (diff.right + card.right) / 2;
        return left < right && top < bottom && diff.right < card.right && gutterX < innerWidth &&
          article.contains(document.elementFromPoint((left + right) / 2, y)) &&
          document.elementFromPoint(gutterX, y) === changes &&
          getComputedStyle(changes).backgroundColor === getComputedStyle(changes.closest('.workbench')).backgroundColor;
      }));

    const firstRow = `${tree} [data-changes-file-id]`;
    await page.click(firstRow);
    check('an already loaded file can be selected before the last page',
      await page.$eval(firstRow, el => el.getAttribute('aria-current')) === 'true');

    await openDiffFind();
    await page.keyboard.type('const value');
    await waitForDiffFindStatus('1 / 200');
    await page.waitForFunction(() => {
      const target = document.querySelector('.git-diff-search-mark--active');
      const row = target?.closest('[data-diff-row-id]')?.getBoundingClientRect();
      return row && Math.abs((row.top + row.bottom) / 2 - innerHeight / 2) < 30;
    }, { timeout: 5000 });
    const focusedSearch = await page.$(diffFindInput);
    const composing = await focusedSearch.evaluate(input => {
      const event = new KeyboardEvent('keydown', {
        key: 'Enter', bubbles: true, cancelable: true, isComposing: true,
      });
      input.dispatchEvent(event);
      return !event.defaultPrevented;
    });
    check('confirming IME composition leaves the current match selected',
      composing && await page.$eval(diffFindStatus, el => el.textContent === '1 / 200'));
    await page.keyboard.press('Enter');
    await waitForDiffFindStatus('2 / 200');
    check('inactive matches retain their text across syntax token boundaries',
      await page.evaluate(() => {
        const highlights = CSS.highlights?.get('githome-diff-find');
        if (!CSS.highlights || typeof StaticRange === 'undefined')
          return document.querySelector('.git-diff-search-mark--inactive')?.textContent === 'const value';
        return highlights?.size > 0 && [...highlights].every(match => {
          const range = new Range();
          range.setStart(match.startContainer, match.startOffset);
          range.setEnd(match.endContainer, match.endOffset);
          return match.startContainer.isConnected && range.toString() === 'const value';
        });
      }));
    await page.evaluate(() => new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(resolve))));
    const tracker = await page.evaluateHandle(selector => {
      const status = document.querySelector(selector);
      const state = () => ({
        rowId: document.querySelector('.git-diff-search-mark--active')
          ?.closest('[data-diff-row-id]')?.getAttribute('data-diff-row-id'),
        scrollY: window.scrollY,
      });
      const statuses = [status.textContent];
      const observer = new MutationObserver(() => statuses.push(status.textContent));
      observer.observe(status, { childList: true, subtree: true, characterData: true });
      return { statuses, before: state(), state, observer };
    }, diffFindStatus);
    try {
      progressiveDiffGate.release.resolve();
      await page.waitForFunction(() =>
        document.querySelectorAll('.git-diff > article').length === 255 &&
        document.querySelector('.changes-file-tree__header .changes-file-tree__count')?.textContent.trim() === '255');
      check('later diff pages extend the file tree without replacing the first page', true);
      check('MR header keeps GitLab totals after the remaining patches load',
        await page.$eval(headerStats, el =>
          !el.closest('header')?.textContent.includes('Обновлён') &&
          [...el.querySelectorAll('span')].map(span => span.textContent).join(' ') === '608 файлов +6322 −7065'));
      await waitForDiffFindStatus('2 / 508');
      check('loading more files keeps the same focused diff search input',
        await focusedSearch.evaluate(input => document.activeElement === input && input.value === 'const value'));
      const { before, after, statuses } = await tracker.evaluate(tracker => {
        tracker.observer.disconnect();
        return { before: tracker.before, after: tracker.state(), statuses: tracker.statuses };
      });
      check('diff search publishes only the final count when a later page arrives',
        statuses.every(status => status === '2 / 200' || status === '2 / 508'), statuses.join(' → '));
      check('loading a diff page preserves the selected match and review position',
        Boolean(before.rowId) && before.rowId === after.rowId && Math.abs(before.scrollY - after.scrollY) < 4);
    } finally {
      await tracker.dispose();
    }
    await page.keyboard.press('Escape');
    check('closing diff search clears the inactive highlight layer',
      await page.evaluate(() => !CSS.highlights?.has('githome-diff-find')));
  } finally {
    progressiveDiffGate.release.resolve();
    progressiveDiffGate = undefined;
  }
};

const checkTouchDiffSearch = async () => {
  await page.setViewport({ width: 390, height: 780, isMobile: true, hasTouch: true });
  await page.goto(`${BASE}/repository/1/merge-requests/159`, { waitUntil: 'domcontentloaded' });
  await page.waitForSelector('.git-diff > article');
  await page.waitForSelector(diffFindInput, { visible: true });
  for (const width of [390, 320]) {
    await page.setViewport({ width, height: 780, isMobile: true, hasTouch: true });
    check(`the full search placeholder fits at ${width}px`,
      await page.$eval(diffFindInput, input => {
        const context = document.createElement('canvas').getContext('2d');
        const placeholder = getComputedStyle(input, '::placeholder');
        context.font = `${placeholder.fontSize} ${placeholder.fontFamily}`;
        const { paddingLeft, paddingRight } = getComputedStyle(input);
        const available = input.clientWidth - parseFloat(paddingLeft) - parseFloat(paddingRight);
        return context.measureText(input.placeholder).width <= available;
      }));
  }
  await page.setViewport({ width: 390, height: 780, isMobile: true, hasTouch: true });
  const safeTop = 24;
  await page.evaluate(top => document.documentElement.style.setProperty('--safe-area-inset-top', top + 'px'), safeTop);
  const position = () => page.$eval(diffFindBar, bar => ({
    style: getComputedStyle(bar).position,
    y: bar.getBoundingClientRect().top,
  }));
  const scroll = (top) => page.evaluate(top => window.scrollTo({ top, behavior: 'instant' }), top);
  const blur = () => page.$eval(diffFindInput, input => input.blur());
  const crumbs = await page.$eval('.workbench-breadcrumbs', nav => nav.getBoundingClientRect().toJSON());
  const atTop = await position();
  await scroll(450);
  const whileIdle = await position();
  check('touch search follows the breadcrumbs below the status bar and scrolls away', atTop.style === 'static' &&
    crumbs.top === safeTop && Math.abs(atTop.y - crumbs.bottom) < 1 && whileIdle.y < safeTop);

  await scroll(0);
  await page.tap(diffFindInput);
  await scroll(450);
  const whileFocused = await position();
  check('the empty touch search sticks below the status bar only while focused', whileFocused.style === 'sticky' &&
    Math.abs(whileFocused.y - safeTop) < 1);
  await blur();
  check('blurring an empty search unpins it', (await position()).style === 'static');

  await scroll(0);
  await page.locator(diffFindInput).fill('virtualSearchTarget');
  await blur();
  await waitForDiffFindStatus('1 / 1');
  await waitForDiffSearchLine('.diff-viewport [data-index="166"]');
  const withQuery = await position();
  check('touch search finds code and stays pinned after blur while the query is filled',
    withQuery.style === 'sticky' && Math.abs(withQuery.y - safeTop) < 1);
  await page.$eval(diffFindInput, input => {
    input.focus({ preventScroll: true });
    input.select();
  });
  await page.keyboard.press('Backspace');
  await waitForDiffFindStatus('');
  check('clearing the query leaves the focused search pinned', (await position()).style === 'sticky');
  await blur();
  check('clearing and blurring returns search to the normal page flow', (await position()).style === 'static');
  await page.locator('.mr-overview-changes-head button').click();
  check('the search button by the changed files focuses the same inline search',
    await page.$eval(diffFindInput, input => document.activeElement === input) &&
    await page.$$eval(diffFindBar, bars => bars.length === 1));
  await page.keyboard.press('Escape');

  await page.evaluate(() => document.documentElement.style.removeProperty('--safe-area-inset-top'));
  await page.setViewport({ width: 1180, height: 800, isMobile: true, hasTouch: true });
  await scroll(0);
  await page.waitForSelector(diffFindInput, { visible: true });
  check('a wide touch device also shows inline search without a shortcut', (await position()).style === 'static');
};

const checkDiffRowSeams = async () => {
  for (const deviceScaleFactor of [1, 1.25, 1.5]) {
    await page.setViewport({ width: 1280, height: 800, deviceScaleFactor });
    await page.evaluate(() => new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(resolve))));
    const strip = await page.$$eval('.diff-viewport .git-diff-code--added', cells => {
      const visible = cells.map(cell => cell.getBoundingClientRect()).filter(rect =>
        rect.top > 150 && rect.bottom < innerHeight - 10);
      const rows = [];
      for (const rect of visible) {
        if (rows.length && Math.abs(rows.at(-1).bottom - rect.top) > 2) rows.length = 0;
        rows.push(rect);
        if (rows.length === 8) break;
      }
      if (rows.length < 8) return null;
      const y = Math.ceil(rows[0].top + 4);
      return {
        x: Math.floor(rows[0].left + rows[0].width * 0.7),
        y,
        height: Math.floor(rows.at(-1).bottom - 4) - y,
        color: getComputedStyle(cells[0]).backgroundColor,
      };
    });
    if (!strip) {
      check(`continuous diff backgrounds at device scale ${deviceScaleFactor}`, false, 'not enough adjacent rows');
      continue;
    }
    const screenshot = await page.screenshot({ encoding: 'base64' });
    const maxDeviation = await page.evaluate(async (base64, { x, y, height, color }) => {
      const sample = new Image();
      sample.src = `data:image/png;base64,${base64}`;
      await sample.decode();
      const canvas = document.createElement('canvas');
      canvas.width = sample.width;
      canvas.height = sample.height;
      const ctx = canvas.getContext('2d');
      ctx.drawImage(sample, 0, 0);
      const { data } = ctx.getImageData(
        Math.round(x * devicePixelRatio),
        Math.round(y * devicePixelRatio),
        1,
        Math.floor(height * devicePixelRatio),
      );
      ctx.fillStyle = color;
      ctx.fillRect(0, 0, 1, 1);
      const expected = ctx.getImageData(0, 0, 1, 1).data;
      return data.reduce((max, value, i) => Math.max(max, Math.abs(value - expected[i % 4])), 0);
    }, screenshot, strip);
    check(`continuous diff backgrounds at device scale ${deviceScaleFactor}`,
      maxDeviation <= 2, `maximum channel deviation ${maxDeviation}`);
  }
  await page.setViewport({ width: 1280, height: 800 });
};

const checkSplitDiff = async () => {
  const splitButton = '.git-diff-file-header .git-diff-split-toggle';
  const splitView = '[data-split-diff]';
  for (const width of [1280, 320]) {
    await page.setViewport({ width, height: 800, isMobile: width === 320, hasTouch: width === 320 });
    await page.goto(`${BASE}/repository/1/merge-requests/157`, { waitUntil: 'domcontentloaded' });
    await page.waitForSelector(splitButton, { visible: true });
    check(`Side-by-side action sits before Files at ${width}px`, await page.$eval(splitButton, button => {
      const next = button.nextElementSibling;
      const header = button.closest('header');
      return next?.tagName === 'A' && new URL(next.href).pathname.endsWith('/files') &&
        header.scrollWidth <= header.clientWidth + 1;
    }));
    await page.click(splitButton);
    await page.waitForSelector(`${splitView} table`, { visible: true });
    check(`Side-by-side aligns the replacement on screen at ${width}px`, await page.$eval(splitView, view => {
      const row = [...view.querySelectorAll('tbody tr')].find(tr => tr.textContent.includes('state="draft"'));
      const [before, after] = row?.cells ?? [];
      const left = before?.getBoundingClientRect();
      const right = after?.getBoundingClientRect();
      const bottom = document.querySelector('.workbench-footer')?.getBoundingClientRect().top ?? innerHeight;
      return Boolean(after?.textContent.includes('state="ready"') && left.right <= right.left &&
        right.right <= innerWidth && right.bottom <= bottom);
    }));
    await page.click(splitButton);
    await page.waitForSelector(splitView, { hidden: true });
    check(`The inline Side-by-side action keeps focus at ${width}px`,
      await page.$eval(splitButton, button => document.activeElement === button && button.getAttribute('aria-pressed') === 'false'));
  }
};

const checkReviewUpdatePosition = async () => {
  await page.setViewport({ width: 1280, height: 800 });
  await page.goto(`${BASE}/repository/1/merge-requests/171?file=long-diff.ts`, { waitUntil: 'domcontentloaded' });
  if (offlineOnly) {
    await page.waitForSelector('.git-diff .diff-viewport [data-index="0"]');
    await page.waitForNetworkIdle();
    const avatarLoaded = () => Array.from(document.querySelectorAll('img[title="Test User"]'))
      .some(image => image.naturalWidth === 4 && image.getBoundingClientRect().width > 0);
    await page.waitForFunction(avatarLoaded, { timeout: 5000 });
    await page.setOfflineMode(true);
    await page.waitForFunction(() => document.body.textContent.includes('Нет сети'));
    check('disconnecting keeps the open patch readable', Boolean(await page.$('.git-diff > article')));
    // Keep the local renderer available, as in Electron, while disconnecting GitLab.
    const override = await page.evaluateOnNewDocument(() => {
      Object.defineProperty(navigator, 'onLine', { configurable: true, value: false });
    });
    const requests = [];
    const capture = request => {
      if (request.url().includes('/git-proxy/')) requests.push(new URL(request.url()).pathname);
    };
    page.on('request', capture);
    await page.goto('about:blank');
    await page.setOfflineMode(false);
    await page.goto(`${BASE}/repository/1/merge-requests/171?file=long-diff.ts`, { waitUntil: 'domcontentloaded' });
    await page.removeScriptToEvaluateOnNewDocument(override.identifier);
    await page.waitForFunction(() => document.body.textContent.includes('Нет сети') &&
      document.body.textContent.includes('Original review diff'));
    await page.waitForSelector('.git-diff .diff-viewport [data-index="0"]');
    await page.waitForNetworkIdle();
    page.off('request', capture);
    check('offline reload restores the private author avatar', await page.evaluate(avatarLoaded));
    check('offline reload restores MR details and patch without requests', !requests.length, requests.join('\n'));
  }
  const row = '.git-diff > article [data-index="70"]';
  await page.waitForSelector('.git-diff .diff-viewport [data-index="0"]');
  await page.evaluate(() => {
    const file = document.querySelector('.git-diff > article');
    window.scrollTo({ top: scrollY + file.getBoundingClientRect().top + 1280, behavior: 'instant' });
  });
  await page.waitForSelector(row);
  const old = await page.$eval(row, el => ({ top: el.getBoundingClientRect().top, scroll: scrollY }));
  pushedDiffGate = { requested: Promise.withResolvers(), release: Promise.withResolvers() };
  try {
    if (offlineOnly) {
      await page.evaluate(() => {
        delete navigator.onLine;
        window.dispatchEvent(new Event('online'));
      });
    } else {
      await page.keyboard.down('Control');
      await page.keyboard.press('KeyR');
      await page.keyboard.up('Control');
    }
    await Promise.race([
      pushedDiffGate.requested.promise,
      sleep(5000).then(() => { throw new Error('GitLab did not request the updated patch'); }),
    ]);
    await page.waitForFunction(() => document.body.textContent.includes('Updated review diff'));
    await page.evaluate(() => new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(resolve))));
    check('a new MR revision keeps the old diff visible while its patch loads',
      (await page.evaluate(() => scrollY)) === old.scroll && Boolean(await page.$(row)));

    pushedDiffGate.release.resolve();
    await page.waitForFunction(() => document.querySelectorAll('.git-diff > article').length === 2);
    const newRow = '.git-diff > article:last-child [data-index="70"]';
    await page.waitForFunction((selector, oldTop) => {
      const row = document.querySelector(selector);
      return row && Math.abs(row.getBoundingClientRect().top - oldTop) < 4;
    }, { timeout: 5000 }, newRow, old.top);
    await sleep(450);
    check('replacing the MR diff preserves the line being read, including after a file deep link',
      await page.$eval(newRow, (el, before) =>
        Math.abs(el.getBoundingClientRect().top - before.top) < 4 && scrollY > before.scroll + 1000,
      old));
  } finally {
    pushedDiffGate.release.resolve();
    pushedDiffGate = undefined;
  }
};

if (reviewUpdateOnly) {
  try {
    await checkReviewUpdatePosition();
    if (offlineOnly) {
      await checkOfflineRecovery({ page, base: BASE, check, outage, screenshotDir, filePath: tsxChange.new_path });
    }
    check('MR revision update has no unhandled page errors', pageErrors.length === 0, pageErrors.join('\n'));
  } catch (error) {
    check('MR revision update', false, error.stack ?? String(error));
  } finally {
    await browser.close();
  }
  process.exit(failures.length ? 1 : 0);
}

if (navigationOnly) {
  reviewPatch = reviewPatch.replace('./badge', '@/badge');
  try {
    await checkNavigation(page, BASE);
    if (pageErrors.length) throw new Error(pageErrors.join('\n'));
  } catch (error) {
    console.error(await page.evaluate(() => document.body.innerText.slice(-750)));
    throw error;
  } finally {
    await browser.close();
  }
  process.exit(0);
}

if (diffSearchOnly) {
  try {
    await page.emulateMediaFeatures([{ name: 'prefers-color-scheme', value: 'dark' }]);
    await page.setViewport({ width: 1280, height: 800 });
    await page.goto(`${BASE}/repository/1/merge-requests/159`, { waitUntil: 'domcontentloaded' });
    await page.waitForSelector('.diff-viewport [data-index="0"]');
    await page.waitForSelector(diffFindBar, { hidden: true });
    const backToTop = '.mr-back-to-top';
    const refreshStatus = '[role="status"][aria-label="Обновление Merge Request"]';
    await page.waitForSelector(refreshStatus, { hidden: true });
    check('back to top is hidden at the start of the review', !(await page.$(backToTop)));
    const scrollDown = () => page.evaluate(() => window.scrollTo({ top: 1200, behavior: 'instant' }));
    await scrollDown();
    await page.waitForSelector(backToTop, { visible: true });
    await checkDiffRowSeams();
    const atBottom = () => page.$eval(backToTop, button => {
      const bounds = button.getBoundingClientRect();
      return getComputedStyle(button).position === 'fixed' &&
        Math.abs(innerWidth - bounds.right - 16) < 1 &&
        Math.abs(innerHeight - bounds.bottom - 16) < 1;
    });
    check('back to top is fixed in the lower-right corner', await atBottom());
    reviewRefreshGate = Promise.withResolvers();
    try {
      await page.keyboard.down('Control');
      await page.keyboard.press('KeyR');
      await page.keyboard.up('Control');
      await page.waitForSelector(refreshStatus, { visible: true, timeout: 5000 });
      check('back to top sits above the refresh indicator', await page.$eval(
        refreshStatus, (status, backToTop) => {
          const spinner = status.parentElement.getBoundingClientRect();
          return Math.abs(innerHeight - spinner.bottom - 16) < 1 &&
            document.querySelector(backToTop).getBoundingClientRect().bottom < spinner.top;
        },
        backToTop,
      ));
      check('the refresh ring visibly rotates in dark mode', await page.$eval(refreshStatus, async status => {
        const style = getComputedStyle(status);
        const before = style.transform;
        await new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(resolve)));
        return document.documentElement.classList.contains('dark') &&
          style.borderTopColor !== style.borderRightColor &&
          style.transform !== before;
      }));
      await page.click(backToTop);
      await page.waitForFunction(() => window.scrollY === 0);
      await page.waitForSelector(backToTop, { hidden: true });
      check('back to top scrolls to the start and hides itself during refresh', true);
      await scrollDown();
      await page.waitForSelector(backToTop, { visible: true });
    } finally {
      reviewRefreshGate.resolve();
      reviewRefreshGate = undefined;
    }
    await page.waitForSelector(refreshStatus, { hidden: true });
    check('back to top drops to the lower-right corner when refresh ends', await atBottom());
    await page.evaluate(() => window.scrollTo({ top: 0, behavior: 'instant' }));
    await page.emulateMediaFeatures([]);
    await checkReviewUpdatePosition();
    // The revision check ends in the second file. Return to the first before testing its virtual window.
    await page.evaluate(() => window.scrollTo({ top: 0, behavior: 'instant' }));
    await checkLongDiffSearch();
    await checkProgressiveDiffs();
    await checkTouchDiffSearch();
    await checkSplitDiff();
    check('diff search has no unhandled page errors', pageErrors.length === 0, pageErrors.join('\n'));
  } catch (error) {
    check('diff search', false, [error.stack ?? String(error), ...pageErrors, ...consoleErrors].join('\n'));
  } finally {
    await browser.close();
  }
  process.exit(failures.length ? 1 : 0);
}

const avatarTitles = () =>
  page.evaluate((names) =>
    [...document.querySelectorAll('[title]')]
      .map((el) => el.getAttribute('title'))
      .filter((t) => names.includes(t)),
  AUTHORS);

const checkMrList = async (label) => {
  const titles = await avatarTitles();
  const hasOneAvatarPerAuthor = AUTHORS.every(
    (author) => titles.filter((title) => title === author).length === 1,
  );
  check(`${label}: one visible avatar per author`, hasOneAvatarPerAuthor, titles.join(', '));
  check(
    `${label}: all authors rendered correctly`,
    AUTHORS.every((a) => titles.includes(a)),
    titles.join(', '),
  );
};

console.log(`\n== githome browser check @ ${BASE} ==`);

await page.goto(`${BASE}/`, { waitUntil: 'domcontentloaded', timeout: 30000 });
await sleep(4500);
const saveWorkspaceShot = async name => {
  if (!screenshotDir) return;
  await page.emulateMediaFeatures([{ name: 'prefers-color-scheme', value: 'dark' }]);
  await page.screenshot({ path: `${screenshotDir}/${name}.png` });
};
await page.waitForSelector('.home-request-row');
if (screenshotDir) {
  const viewport = page.viewport();
  await page.setViewport({ width: 1280, height: 800 });
  await saveWorkspaceShot('githome-home');
  await page.setViewport(viewport);
}

await checkHomeKeyboard({ page, check });

try {
  const rows = '.home-request-row';
  await page.waitForFunction(selector => {
    const cards = Array.from(document.querySelectorAll(selector), row => row.innerText);
    return cards.some(text => text.includes('group/alpha') && text.includes('Одобрено') && text.includes('Решено 2/2')) &&
      cards.some(text => text.includes('group/platform/beta') && text.includes('Запрошены правки') && !text.includes('Одобрено'));
  }, { timeout: 5000 }, rows);
  check('home review badges distinguish identical MR numbers in different projects', true);
  check('home MR rows highlight only the repository name in a nested path',
    await page.$eval(`${rows} [title="group/platform/beta"]`, path => {
      const repo = path.querySelector('.home-request-repository');
      return path.textContent === 'group/platform/beta' && repo?.textContent === 'beta' &&
        getComputedStyle(repo).color !== getComputedStyle(path).color;
    }));
  await page.click('button::-p-text(Мои MR)');
  await page.waitForFunction(selector => [...document.querySelectorAll(selector)].some(row =>
    row.innerText.includes('Refine navigation') && row.innerText.includes('Не решено')), { timeout: 5000 }, rows);
  check('authored MRs on the dashboard also show review badges', true);
  const command = '.home-command input';
  await page.type(command, 'refine navigation');
  check('home search filters the current MR queue', await page.$$eval(rows, items => items.length === 1 && items[0].innerText.includes('Refine navigation')));
  await page.$eval(command, input => {
    Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value').set.call(input, '');
    input.dispatchEvent(new Event('input', { bubbles: true }));
  });
  const authored = '.home-review button[aria-pressed="true"]::-p-text(Мои MR)';
  await page.waitForSelector('.home-project-row', { visible: true });
  await page.click('.home-project-row');
  await page.waitForFunction(() => location.pathname.startsWith('/repository/'));
  await page.click('.workbench-brand');
  await page.waitForSelector(authored, { visible: true });
  check('the selected MR scope survives returning to home', true);
  await page.reload({ waitUntil: 'domcontentloaded' });
  await page.waitForSelector(authored, { visible: true });
  await page.waitForFunction(selector => [...document.querySelectorAll(selector)].some(row =>
    row.innerText.includes('Refine navigation')), { timeout: 5000 }, rows);
  check('the selected MR scope and its results survive a reload', true);
  await page.click('button::-p-text(На моё ревью)');
  await page.reload({ waitUntil: 'domcontentloaded' });
  await page.waitForSelector('.home-review button[aria-pressed="true"]::-p-text(На моё ревью)', { visible: true });
  check('switching back to the review queue is also persisted', true);
} catch (error) {
  check('review badges in both dashboard tabs', false, String(error));
}

await page.waitForSelector('.home-project-row', { visible: true });
check('home: projects are visible without opening a menu', await page.$$eval('.home-project-row', rows =>
  rows.some(row => row.innerText.includes('group/alpha'))));
check('home: MR rows include branches and update times', await page.$$eval('.home-request-row', rows =>
  rows.length > 0 && rows.every(row => row.querySelector('time[datetime]') && row.innerText.includes('→'))));
await page.type('.home-project-search input', 'alpha');
check('the project panel filters loaded projects', await page.$$eval('.home-project-row', rows => rows.length === 1 && rows[0].textContent.includes('group/alpha')));
await page.click('.home-project-row');
await sleep(4000);
check('repository page opened', page.url().includes('/repository/1'));

await page.click('.workbench-sections button::-p-text(Мерж-реквесты)');
check('click "Merge requests"', new URL(page.url()).pathname.endsWith('/merge-requests'));
await sleep(4000);
await checkMrList('MR list');

const historyArrow = async (key, pathname) => {
  await page.keyboard.down('Alt');
  try {
    await page.keyboard.press(key);
  } finally {
    await page.keyboard.up('Alt');
  }
  await page.waitForFunction(expected => location.pathname === expected, { timeout: 5000 }, pathname);
};
await historyArrow('ArrowLeft', '/repository/1');
check('Alt+Left goes back to the repository', true);
await sleep(2500);
await historyArrow('ArrowRight', '/repository/1/merge-requests');
check('Alt+Right goes forward to the merge request list', true);
await sleep(3000);
await checkMrList('MR list after back/forward');

const listViewport = page.viewport();
try {
  const expectedStatuses = {
    1: ['Одобрено · 1', 'Решено 2/2'],
    2: ['Одобрений 1', 'Не решено · 1'],
    3: ['Одобрено · 1'],
    4: ['Одобрений 0', 'Решено 1/1'],
    5: [],
    11: ['Не решено · 2'],
  };
  for (const width of [1280, 320]) {
    await page.setViewport({ width, height: 800 });
    await page.waitForFunction((expected) => Object.entries(expected).every(([iid, statuses]) => {
      const row = document.querySelector(`main button[aria-label^="Открыть !${iid} "]`);
      const summary = document.getElementById(row?.getAttribute('aria-describedby') ?? '');
      if (!summary || !row.closest('li')?.contains(summary)) return false;
      const visible = [...summary.children]
        .map(badge => badge.innerText.trim().replace(/\s+/g, ' '))
        .filter(text => /^(?:Одобрено|Решено|Не решено|Одобрений)(?:\s|$)/.test(text));
      const bounds = row.getBoundingClientRect();
      return visible.length === statuses.length && statuses.every(status => visible.includes(status)) &&
        bounds.left >= 0 && bounds.right <= window.innerWidth && row.scrollWidth <= row.clientWidth;
    }), { timeout: 5000 }, expectedStatuses);
    check(`MR rows show accurate review statuses within the ${width}px viewport`, true);
    await checkMrListReactions(width);
    check(`Long MR title wraps without overlapping its number at ${width}px`, await page.$eval(
      'main button[aria-label^="Открыть !4 "]',
      (row, expectedTitle) => {
        const number = row.closest('li')?.querySelector('span');
        const title = number?.nextElementSibling;
        if (number?.textContent !== '!4' || title?.textContent !== expectedTitle) return false;
        const range = document.createRange();
        range.selectNodeContents(title);
        const lines = [...range.getClientRects()];
        const numberRect = number.getBoundingClientRect();
        const titleRect = title.getBoundingClientRect();
        return lines.length > 1 && lines.every(line =>
          (numberRect.right <= line.left || numberRect.bottom <= line.top) &&
          line.left >= titleRect.left - 1 && line.right <= titleRect.right + 1 &&
          line.right <= innerWidth + 1);
      },
      longMrTitle,
    ));
  }
  check('MR list displays open and draft states in Russian',
    await page.$eval('main button[aria-label^="Открыть !1 "]', row => row.closest('li').innerText.includes('Открыт')) &&
    await page.$eval('main button[aria-label^="Открыть !11 "]', row => row.closest('li').innerText.includes('Черновик')));
} catch (error) {
  check('review statuses in the MR list', false, String(error));
} finally {
  await page.setViewport(listViewport);
}

try {
  const search = 'main input[aria-label="Поиск merge requests по названию или номеру"]';
  const clearSearch = 'main button[aria-label="Очистить поиск"]';
  const waitForRows = (iids) => page.waitForFunction((expected) => {
    const ids = [...document.querySelectorAll('main button[aria-label^="Открыть !"]')]
      .map(button => Number(button.getAttribute('aria-label').match(/!(\d+)/)[1]));
    return ids.length === expected.length && expected.every(id => ids.includes(id));
  }, { timeout: 5000 }, iids);

  const mineFilter = await page.waitForSelector('main [data-mr-list-filter="mine"]');
  await mineFilter.focus();
  await page.keyboard.press('Enter');
  await waitForRows([11, 12, 13]);
  check('switching MR filters keeps keyboard focus on the selected button',
    await mineFilter.evaluate(button => document.activeElement === button && button.getAttribute('aria-pressed') === 'true'));
  check('Мои shows only authored MRs across all states', true);

  await page.type(search, 'release notes');
  await waitForRows([12]);
  check('title search on Мои excludes a matching MR by another author', true);

  await page.click(clearSearch);
  await page.type(search, '!13');
  await waitForRows([13]);
  await page.click(clearSearch);
  await page.type(search, '!2');
  await page.waitForFunction(() => document.querySelector('main')?.innerText.includes('По вашему запросу ничего не найдено'), { timeout: 5000 });
  await page.click('main [data-mr-list-filter="opened"]');
  await waitForRows([2]);
  await page.click(clearSearch);
  await waitForRows([1, 2, 3, 4, 5, 11]);
  check('IID search stays scoped until switching back to Открытые', true);

  const authorFilter = 'main button[aria-label^="Фильтр по автору"]';
  const authorSearch = 'main input[aria-label="Поиск по имени или логину"]';
  await page.click(authorFilter);
  await page.type(authorSearch, 'Bob Jones');
  const option = 'main ::-p-aria(Bob Jones @bob.jones[role="button"])';
  await page.waitForSelector(option, { timeout: 5000 });
  await page.click(option);
  await waitForRows([2]);
  await page.click('main [data-mr-list-filter="closed"]');
  await waitForRows([14]);
  await page.type(search, 'Replace sidebar');
  await page.waitForFunction(() => document.querySelector('main')?.innerText.includes('По вашему запросу ничего не найдено'), { timeout: 5000 });
  await page.click(clearSearch);
  await waitForRows([14]);
  await page.click(authorFilter);
  await page.click('main ::-p-aria(Все авторы[role="button"])');
  await waitForRows([13, 14]);
  await page.click('main [data-mr-list-filter="opened"]');
  await waitForRows([1, 2, 3, 4, 5, 11]);
  check('MR list finds an author by name and combines the author with state and title', true);
} catch (error) {
  check('authored MR filter and search', false, String(error));
}

const workspace = 'aside[aria-label="Рабочая область"]';
const workspaceTrigger = `${workspace} button[aria-expanded]`;
const workspaceTree = `${workspace} nav[aria-label="Навигационное дерево"]`;
const workspaceOption = 'button[data-workbench-option]';
const workspaceTabOption = 'button[data-workbench-option="tab"]';
const waitForWorkspace = (expanded) => page.waitForSelector(
  `${workspace}[data-expanded="${expanded}"]`, { timeout: 3000 },
);
const leaveWorkspace = () => page.mouse.move(page.viewport().width - 20, 60);
const openWorkspace = async () => {
  await leaveWorkspace();
  await page.hover(workspaceTrigger);
  await waitForWorkspace(true);
};

const openMrFromProject = async (projectId, iid) => {
  await page.goto(`${BASE}/repository/${projectId}/merge-requests`, {
    waitUntil: 'domcontentloaded',
    timeout: 30000,
  });
  const title = `Mock MR #${iid}`;
  await page.locator(`main button[aria-label^="Открыть !${iid} "]`).click();
  const detailPath = `/repository/${projectId}/merge-requests/${iid}`;
  await page.waitForFunction((path, expectedTitle) => location.pathname === path &&
    [...document.querySelectorAll('main h1')].some(heading => heading.textContent === expectedTitle),
  { timeout: 5000 }, detailPath, title);
  await page.waitForSelector(workspaceTrigger, { timeout: 3000 });
  return page.$eval(workspaceTrigger, trigger => trigger.getAttribute('aria-expanded') === 'false');
};

check('open MR tab from first repository with the workspace picker collapsed', await openMrFromProject(1, 1));
const reviewCardViewport = page.viewport();
try {
  for (const width of [1440, 980, 320]) {
    await page.setViewport({ ...reviewCardViewport, width, height: 800 });
    await page.waitForSelector('.mr-review-progress[data-complete="true"]', { timeout: 5000 });
    check(`MR review is visible in the expected position at ${width}px`,
      await page.$eval('.mr-review', card => {
        const title = document.querySelector('main h1').getBoundingClientRect();
        const tabs = document.querySelector('.mr-overview-segments').getBoundingClientRect();
        const bounds = card.getBoundingClientRect();
        const actions = card.querySelector('.mr-review-actions').getBoundingClientRect();
        const header = document.querySelector('.mr-overview-header').getBoundingClientRect();
        const context = card.closest('.mr-context-panel');
        const positioned = innerWidth > 1139
          ? context?.firstElementChild.contains(card) && bounds.left >= header.right && bounds.top >= header.top && bounds.top < title.bottom
          : title.bottom <= bounds.top && bounds.bottom <= tabs.top;
        return positioned &&
          actions.bottom <= innerHeight && bounds.right <= innerWidth &&
          card.scrollWidth <= card.clientWidth &&
          card.querySelector('.mr-review-status').textContent.trim() === 'Одобрено';
      }));
  }
} catch (error) {
  check('MR review card layout', false, String(error));
} finally {
  await page.setViewport(reviewCardViewport);
}
check('open another MR in the first repository with the workspace picker collapsed', await openMrFromProject(1, 3));
check('open MR tab from second repository with the workspace picker collapsed', await openMrFromProject(2, 2));

await page.setViewport({ width: 980, height: 640, deviceScaleFactor: 1.5 });
const headerLayout = await page.$eval('.workbench-header', header => {
  const toolbar = header.querySelector('.workbench-toolbar');
  const brand = toolbar.querySelector('.workbench-brand');
  const tabs = toolbar.querySelector('.workbench-tabs');
  const searchButton = toolbar.querySelector('.workbench-command');
  const search = searchButton.getBoundingClientRect();
  const icon = searchButton.querySelector('svg').getBoundingClientRect();
  const shortcut = searchButton.querySelector('kbd').getBoundingClientRect();
  const settings = toolbar.querySelector('button[aria-label="Настройки"]').getBoundingClientRect();
  const { paddingLeft, paddingRight } = getComputedStyle(toolbar);
  return brand.textContent.trim() === '' &&
    brand.querySelector('img').getBoundingClientRect().width === 20 &&
    header.getBoundingClientRect().height === 36 &&
    paddingLeft === '8px' && paddingRight === '0px' &&
    tabs?.contains(document.querySelector('.workbench-picker')) &&
    tabs.getBoundingClientRect().right <= search.left &&
    searchButton.childElementCount === 2 && shortcut.width > 0 &&
    shortcut.left - icon.right === 6 && Math.abs(search.width - icon.width - shortcut.width - 22) < 1 &&
    settings.left - search.right === 6 && settings.top === search.top &&
    !toolbar.querySelector('button[aria-label^="Переключить аккаунт"]');
});
check('logo, workspace tabs and compact search share one header row', headerLayout);
const mainLayout = () => page.$eval('main', main => {
  const { x, y, width } = main.getBoundingClientRect();
  return { x, y, width };
});
const mainBeforeOpening = await mainLayout();
await openWorkspace();
await page.click(workspaceTrigger);
check('clicking the open Workspace trigger leaves the panel open',
  await page.$eval(workspaceTrigger, button => button.getAttribute('aria-expanded') === 'true'));
const workspaceOpen = await page.$eval(workspace, (aside) => {
  const nav = aside.querySelector('nav[aria-label="Навигационное дерево"]');
  const withinColumn = (elements) => {
    const rows = [...elements].map((element) => element.getBoundingClientRect());
    return rows.every((row, index) => index === 0 || (
      Math.abs(row.left - rows[0].left) < 1 && row.top >= rows[index - 1].bottom - 1
    ));
  };
  const trigger = aside.querySelector('button[aria-expanded]');
  const root = nav.querySelector('ul');
  const alpha = nav.querySelector('button[title="group/alpha"]')?.closest('li');
  const platform = nav.querySelector('button[title="group/platform"]')?.closest('li');
  const beta = nav.querySelector('button[title="group/platform/beta"]')?.closest('li');
  const alphaRows = alpha?.querySelectorAll(':scope > ul > li') ?? [];
  return {
    expanded: trigger.getAttribute('aria-expanded') === 'true',
    position: getComputedStyle(aside.closest('.workbench-header')).position,
    opensDown: nav.getBoundingClientRect().top >= trigger.getBoundingClientRect().bottom - 1,
    navWidth: nav.clientWidth,
    navScrollWidth: nav.scrollWidth,
    nestedGroups: root.children.length === 1 && platform?.contains(beta) &&
      platform.parentElement === alpha?.parentElement,
    verticalTabs: alphaRows.length >= 2 && withinColumn(alphaRows),
  };
});

check(
  'hover reveals the sticky workspace list below the trigger at 980px',
  workspaceOpen.expanded && workspaceOpen.position === 'sticky' && workspaceOpen.opensDown,
  JSON.stringify(workspaceOpen),
);
const mainWhileOpen = await mainLayout();
check('opening the workspace picker does not move the page',
  Object.entries(mainBeforeOpening).every(([key, value]) => Math.abs(mainWhileOpen[key] - value) < 1),
  JSON.stringify({ before: mainBeforeOpening, open: mainWhileOpen }),
);
check(
  'workspace nests projects and subgroups without horizontal scrolling at 980px',
  workspaceOpen.nestedGroups && workspaceOpen.verticalTabs && workspaceOpen.navScrollWidth <= workspaceOpen.navWidth,
);

try {
  await page.waitForSelector(`${workspaceTree} button[title="Mock MR #1"] [title="MR одобрен. Одобрений: 1"]`, { timeout: 5000 });
  await page.waitForSelector(`${workspaceTree} button[title="Mock MR #1"] [title="Закрыто обсуждений: 2 из 2"]`, { timeout: 5000 });
  check('workspace shows approval and resolved discussion icons', true);
} catch (error) {
  check('workspace shows approval and resolved discussion icons', false, String(error));
}
await page.click(`${workspaceTree} button[aria-label="Свернуть platform"]`);
check('workspace subgroups can be collapsed',
  !(await page.$(`${workspaceTree} button[title="group/platform/beta"]`)));
await page.keyboard.press('ArrowUp');
check('workspace arrows move from a group toggle to the previous visible row',
  await page.$eval(workspaceTree, (nav, selector) => [...nav.querySelectorAll(selector)].at(-1) === document.activeElement, workspaceTabOption));
await page.keyboard.press('ArrowDown');
await page.keyboard.press('ArrowDown');
check('workspace arrows focus the group label and skip collapsed descendants',
  await page.$eval(`${workspaceTree} button[title="group/platform"]`, button => button === document.activeElement));
await page.click(`${workspaceTree} button[aria-label="Развернуть platform"]`);
await page.keyboard.press('ArrowUp');
await page.keyboard.press('ArrowDown');
await page.keyboard.press('Enter');
await page.waitForFunction(() => decodeURIComponent(location.pathname) === '/group/group/platform', { timeout: 5000 });
check('pressing Enter on a focused subgroup opens its GitLab group page', true);
await openWorkspace();

await leaveWorkspace();
await waitForWorkspace(false);
check('workspace closes when the pointer leaves', true);

await page.focus(workspaceTrigger);
await page.keyboard.press('Enter');
await waitForWorkspace(true);
check('opening the workspace picker with Enter focuses its first available tab',
  await page.$eval(workspaceTree, (nav, selector) => nav.querySelector(selector) === document.activeElement, workspaceTabOption));
await page.focus(workspaceTrigger);
const rowCount = await page.$eval(workspaceTree, (nav, selector) => {
  nav.style.maxHeight = '120px';
  return nav.querySelectorAll(selector).length;
}, workspaceOption);
const workspaceFocus = () => page.$eval(workspaceTree, (nav, selector) => {
  const active = document.activeElement;
  const row = active.closest('[data-workbench-row]');
  const bounds = row?.getBoundingClientRect();
  const panel = nav.getBoundingClientRect();
  return {
    index: [...nav.querySelectorAll(selector)].indexOf(active),
    primary: row?.querySelector(selector) === active,
    visible: bounds?.top >= panel.top - 1 && bounds?.bottom <= panel.bottom + 1,
    scrollTop: nav.scrollTop,
    pageScroll: window.scrollY,
  };
}, workspaceOption);
const pageBeforeArrows = await page.evaluate(() => window.scrollY);
const visited = [];
for (let index = 0; index < rowCount; index++) {
  await page.keyboard.press('ArrowDown');
  visited.push(await workspaceFocus());
}
await page.keyboard.press('ArrowDown');
const bottomFocus = await workspaceFocus();
await page.keyboard.press('ArrowUp');
const previousFocus = await workspaceFocus();
check('workspace arrows focus group, project and tab labels, clamp at the ends and scroll only the panel',
  rowCount > 1 && visited.every((focus, index) =>
    focus.index === index && focus.primary && focus.visible && focus.pageScroll === pageBeforeArrows) &&
  bottomFocus.index === rowCount - 1 && bottomFocus.scrollTop > 0 &&
  previousFocus.index === rowCount - 2 && previousFocus.visible);
await page.$eval(workspaceTree, nav => nav.style.removeProperty('max-height'));
await page.keyboard.press('Escape');
await waitForWorkspace(false);
check('Escape closes the workspace and returns focus to its trigger',
  await page.$eval(workspaceTrigger, trigger => document.activeElement === trigger),
);

const workspaceShortcut = await page.evaluate(() =>
  /Mac|iPad|iPhone/.test(navigator.platform) ? 'Meta' : 'Control',
);
const toggleWorkspaceShortcut = async () => {
  await page.keyboard.down(workspaceShortcut);
  await page.keyboard.down('Shift');
  try {
    await page.keyboard.press('KeyE');
  } finally {
    await page.keyboard.up('Shift');
    await page.keyboard.up(workspaceShortcut);
  }
};
await page.focus('.workbench-brand');
await toggleWorkspaceShortcut();
await waitForWorkspace(true);
check('workspace shortcut opens the panel and focuses the list',
  await page.$eval(workspaceTree, (nav, selector) => nav.querySelector(selector) === document.activeElement, workspaceTabOption));
await toggleWorkspaceShortcut();
await waitForWorkspace(false);
check('pressing the workspace shortcut again closes it and focuses the trigger',
  await page.$eval(workspaceTrigger, trigger => document.activeElement === trigger));

const desktopWorkspaceViewport = page.viewport();
await page.setViewport({ ...desktopWorkspaceViewport, width: 320 });
await openWorkspace();
check('the compact header keeps tabs scrollable and the workspace menu in the mobile viewport',
  await page.$eval('.workbench-header', header => {
    const scroller = header.querySelector('.workbench-tab-scroll');
    const menu = header.querySelector('.workbench-picker nav').getBoundingClientRect();
    const search = header.querySelector('.workbench-command').getBoundingClientRect();
    return scroller.clientWidth > 0 && scroller.scrollWidth > scroller.clientWidth &&
      menu.left >= 0 && menu.right <= innerWidth &&
      search.width === 32 && header.scrollWidth <= header.clientWidth;
  }),
);
await page.mouse.move(1, 60);
await page.setViewport(desktopWorkspaceViewport);

const inactiveMrTab = '.workbench-tab-target[title$="Mock MR #3"]';
const routeBeforeClosing = page.url();
await page.click(inactiveMrTab, { button: 'middle' });
await page.waitForSelector(inactiveMrTab, { hidden: true });
check('middle-click closes an inactive MR tab without changing the route', page.url() === routeBeforeClosing);
await openWorkspace();

const sidebarState = await page.evaluate(() => {
  const sidebar = document.querySelector('nav[aria-label="Навигационное дерево"]');
  return {
    titles: [...(sidebar?.querySelectorAll('button[title]') ?? [])]
      .map((button) => button.getAttribute('title')),
    text: sidebar?.textContent ?? '',
  };
});
check(
  'both MR tabs persist and are grouped by repository',
  sidebarState.titles.includes('Mock MR #1') &&
    sidebarState.titles.includes('Mock MR #2') &&
    sidebarState.titles.includes('group/alpha') &&
    sidebarState.titles.includes('group/platform/beta'),
  JSON.stringify(sidebarState),
);
check('MR numbers are not displayed in the sidebar', !sidebarState.text.includes('!1') && !sidebarState.text.includes('!2'));

const alphaRepositoryGroup = await page.$('nav[aria-label="Навигационное дерево"] button[title="group/alpha"]');
check('repository group is clickable', Boolean(alphaRepositoryGroup));
if (alphaRepositoryGroup) {
  await alphaRepositoryGroup.click();
  await sleep(1000);
  check('clicking a repository group opens that repository', new URL(page.url()).pathname.endsWith('/repository/1'));
}

await openWorkspace();
const firstMrTab = await page.$('nav[aria-label="Навигационное дерево"] button[title="Mock MR #1"]');
check('switch to the first MR tab', Boolean(firstMrTab));
if (firstMrTab) {
  await firstMrTab.click();
  await sleep(1000);
  check('first MR tab becomes active', new URL(page.url()).pathname.endsWith('/repository/1/merge-requests/1'));
  check('the Code control stays visible when the MR has no changed files',
    await page.$eval('.mr-files-sidebar .changes-file-tree__header', header =>
      header.querySelector('.changes-file-tree__count')?.textContent === '0' &&
      Array.from(header.querySelectorAll('a')).some(link =>
        link.textContent === 'Код' && new URL(link.href).searchParams.get('commit') === 'abc123')));

  const activeMrTab = '.workbench-tab-target[title$="Mock MR #1"][aria-current="page"]';
  await page.click(activeMrTab, { button: 'middle' });
  await page.waitForFunction(() => location.pathname === '/repository/2/merge-requests/2', { timeout: 5000 });
  check('middle-click on the active MR tab switches to the remaining MR',
    !await page.$('.workbench-tab-target[title$="Mock MR #1"]'));
}

try {
  const pipelineTab = path => `.workbench-tab-target[title="${path} · Пайплайны"]`;
  const alpha = pipelineTab('group/alpha');
  const beta = pipelineTab('group/platform/beta');
  await page.goto(`${BASE}/repository/2`, { waitUntil: 'domcontentloaded' });
  await page.locator('.workbench-sections ::-p-aria([name="Пайплайны"][role="button"])')
    .setTimeout(5000).click();
  await page.waitForSelector(`${beta}[aria-current="page"]`, { timeout: 5000 });
  await page.goto(`${BASE}/repository/1/pipelines`, { waitUntil: 'domcontentloaded' });
  await page.waitForSelector(`${alpha}[aria-current="page"]`, { timeout: 5000 });
  const switchTab = async (selector, reverse = false) => {
    await page.keyboard.down('Control');
    if (reverse) await page.keyboard.down('Shift');
    try {
      await page.keyboard.press('Tab');
    } finally {
      if (reverse) await page.keyboard.up('Shift');
      await page.keyboard.up('Control');
    }
    await page.waitForSelector(`${selector}[aria-current="page"]`, { timeout: 5000 });
    return page.$eval(selector, tab => document.activeElement === tab);
  };
  const homeTab = '.workbench-tab-home';
  const mrTab = '.workbench-tab-target[title$="Mock MR #2"]';
  await switchTab(homeTab);
  const reverseFocus = [
    await switchTab(alpha, true),
    await switchTab(beta, true),
    await switchTab(mrTab, true),
    await switchTab(homeTab, true),
  ];
  check('Ctrl+Shift+Tab cycles left, wraps from Home and focuses the selected tab',
    reverseFocus.every(Boolean));
  await switchTab(mrTab);
  await switchTab(beta);
  await switchTab(alpha);
  check('Ctrl+Tab cycles through workspace tabs in order and returns to Home', true);
  await openWorkspace();
  const betaRow = `${workspaceTree} li:has(> div > button[title="group/platform/beta"]) > ul button[title="Пайплайны"]`;
  await page.click(betaRow);
  await page.waitForSelector(`${beta}[aria-current="page"]`, { timeout: 5000 });
  check('opening Pipelines from the project menu or by URL keeps one workspace tab per repository',
    new URL(page.url()).pathname === '/repository/2/pipelines' &&
    (await page.$$(alpha)).length === 1 && (await page.$$(beta)).length === 1);
  await page.keyboard.down('Control');
  await page.keyboard.press('F4');
  await page.keyboard.up('Control');
  await page.waitForSelector(`${alpha}[aria-current="page"]`, { timeout: 5000 });
  check('Ctrl+F4 closes only the active workspace tab', !await page.$(beta));
  await page.click(alpha, { button: 'middle' });
  await page.waitForSelector('.workbench-tab-target[title$="Mock MR #2"][aria-current="page"]', { timeout: 5000 });
  check('closing the active Pipelines tab selects the next tab, including a merge request',
    !await page.$(alpha) && !await page.$(beta) &&
    new URL(page.url()).pathname === '/repository/2/merge-requests/2');
} catch (error) {
  check('Pipelines workspace tabs', false, String(error));
}

const checkTsxColors = async (cardSelector, label, search = false) => {
  const result = await page.waitForFunction((selector, searching) => {
    const card = document.querySelector(selector);
    if (!card) return false;
    const rows = [...card.querySelectorAll('.git-diff-code code')];
    const countColors = (row) => {
      const colors = new Set();
      const text = document.createTreeWalker(row, NodeFilter.SHOW_TEXT);
      while (text.nextNode()) {
        const parent = text.currentNode.parentElement;
        if (text.currentNode.textContent.trim() && !parent.closest('mark')) {
          colors.add(getComputedStyle(parent).color);
        }
      }
      return colors.size;
    };
    const context = rows.find(row => row.textContent.startsWith('import '));
    const added = rows.find(row => row.textContent.startsWith('export const highlightLabel'));
    const before = rows.find(row => row.textContent.includes('state="draft"'));
    const after = rows.find(row => row.textContent.includes('state="ready"'));
    // Tokenization is lazy. Wait for the grammar to reach this visible file.
    if (!context || countColors(context) < 3 || !added || !before || !after) return false;
    if ([added, before, after].some(row => countColors(row) < 3)) return false;
    if (searching && !added.querySelector('mark')) return false;
    return {
      added: countColors(added),
      before: countColors(before),
      after: countColors(after),
      removedWord: before.querySelector('.git-diff-inline-removed')?.textContent,
      addedWord: after.querySelector('.git-diff-inline-added')?.textContent,
    };
  }, { timeout: 8000 }, cardSelector, search);
  const colors = await result.jsonValue();
  await result.dispose();
  check(label, colors.added >= 3 && colors.before >= 3 && colors.after >= 3 &&
    colors.removedWord === 'draft' && colors.addedWord === 'ready', JSON.stringify(colors));
};

const filesNavigationViewport = page.viewport();
try {
  await page.setViewport({ width: 1280, height: 800 });
  const mrPath = '/repository/1/merge-requests/157';
  const filesPath = '/repository/1/files';
  const openFile = '.git-diff > article:first-child a[title="Открыть файл в разделе «Файлы»"]';
  const backToMr = `main a[href^="${mrPath}?"]`;
  const selectedFile = 'main aside nav button[aria-current="true"]';
  await page.goto(BASE + mrPath, { waitUntil: 'domcontentloaded' });
  await page.waitForSelector(openFile, { visible: true });
  const fileHref = await page.$eval(openFile, link => link.href);
  const expectedFileQuery = new URL(fileHref).searchParams;
  await page.locator(openFile).setTimeout(5000).click();
  await page.waitForSelector(backToMr, { visible: true });
  const filesUrl = new URL(page.url());
  check('Files displays a return button for the originating MR',
    filesUrl.pathname === filesPath &&
    expectedFileQuery.has('file') &&
    filesUrl.searchParams.get('file') === expectedFileQuery.get('file') &&
    filesUrl.searchParams.get('commit') === expectedFileQuery.get('commit') &&
    await page.$eval(backToMr, link => link.textContent?.trim()) === 'Назад к MR');
  await page.waitForSelector(selectedFile, { visible: true });
  check('Files expands only the folders leading to the file opened from the MR',
    await page.$eval(selectedFile, button => button.textContent?.trim()) === 'summary.tsx' &&
    await page.$$eval('main aside nav button[aria-expanded="true"]', buttons =>
      buttons.map(button => button.textContent?.trim()).join('/')) === 'packages/feature-14');
  await page.click(backToMr);
  await page.waitForSelector(openFile, { visible: true });
  check('Files returns to the MR review without carrying the file query', new URL(page.url()).pathname === mrPath && !new URL(page.url()).searchParams.has('file'));

  await page.goto(`${BASE}${filesPath}?${new URLSearchParams({ file: tsxChange.new_path })}`, { waitUntil: 'domcontentloaded' });
  await page.waitForSelector(selectedFile, { visible: true });
  check('Files reveals a deep-linked file after resolving the default branch',
    await page.$eval(selectedFile, button => button.textContent?.trim()) === 'summary.tsx');
  check('Files opened directly has no MR return button',
    await page.$eval('main', main => !Array.from(main.querySelectorAll('a')).some(link => link.textContent?.trim() === 'Назад к MR')));

  const findInFile = 'input[aria-label="Найти в файле"]';
  const searchCount = repositorySearchRequests.length;
  const modifiedKey = async (modifier, key) => {
    await page.keyboard.down(modifier);
    await page.keyboard.press(key);
    await page.keyboard.up(modifier);
  };
  await page.waitForSelector('main article code[data-source-line-code] span');
  await modifiedKey('Control', 'f');
  await page.waitForFunction(selector => document.activeElement === document.querySelector(selector), {}, findInFile);
  await page.keyboard.type('platform.set');
  await page.waitForFunction(() => document.querySelector('main article output')?.textContent === '1/2');
  check('Ctrl+F finds literal text across syntax tokens with no GitLab request',
    repositorySearchRequests.length === searchCount &&
    await page.evaluate(() =>
      Array.from(CSS.highlights.get('githome-file-find') ?? []).map(range => range.toString()).join(',') === 'platform.set,platform.set'));
  await page.keyboard.press('Enter');
  await page.waitForFunction(() => document.querySelector('main article output')?.textContent === '2/2' && window.scrollY > 0);
  await modifiedKey('Shift', 'Enter');
  await page.waitForFunction(() => document.querySelector('main article output')?.textContent === '1/2');
  await page.keyboard.press('Escape');
  check('File search navigates in both directions and Escape clears highlights',
    !await page.$(findInFile) &&
    await page.evaluate(() => !CSS.highlights.has('githome-file-find')));

} catch (error) {
  check('navigation between the MR and Files', false, String(error));
} finally {
  await page.setViewport(filesNavigationViewport);
}

try {
  await checkFileMermaid({ page, base: BASE, check, useMarkdownFallback: value => { markdownFallback = value; } });
} catch (error) {
  check('Mermaid in repository Markdown files', false, String(error));
} finally {
  markdownFallback = false;
}
await checkFilesTree({ page, base: BASE, check, filePath: tsxChange.new_path });
await checkFilesCommits({ page, base: BASE, check });
await checkRepositoryPalette({ page, base: BASE, check, filePath: tsxChange.new_path });
await checkFileFind({ page, base: BASE, check, filePath: tsxChange.new_path });

try {
  await page.setViewport({ width: 1280, height: 800 });
  await resetSnapshots();
  reviewCommentsEnabled = true;
  showSourceThreadFixtures = true;
  const mrPath = '/repository/1/merge-requests/157';
  const openFile = '.git-diff > article:first-child a[title="Открыть файл в разделе «Файлы»"]';
  const lineButton = line => `[data-source-comment-line="${line}"]`;
  await page.goto(BASE + mrPath, { waitUntil: 'domcontentloaded' });
  await page.waitForSelector(openFile, { visible: true });
  const linkedFiles = await page.$eval(openFile, el => el.href);
  await page.locator(openFile).setTimeout(5000).click();

  await page.waitForSelector(lineButton(2), { visible: true });
  const statusIcon = 'main aside nav button[aria-current="true"] [role="img"][aria-label="Изменён"]';
  await page.waitForSelector(statusIcon, { visible: true });
  check('Files marks the changed file in the repository tree', true);

  const openThread = '[data-source-line="2"] + .git-diff-discussion';
  const resolvedThread = '[data-source-line="3"] + div:has(.git-diff-thread-avatar-button)';
  await page.waitForFunction(selector =>
    document.querySelector(selector)?.textContent.includes('Open source thread'), {}, openThread);
  await page.waitForSelector(resolvedThread, { visible: true });
  await page.click(`${resolvedThread} button[aria-expanded="false"]`);
  await page.waitForFunction(() =>
    document.querySelector('[data-source-line="3"] + .git-diff-discussion')?.textContent.includes('Resolved source thread'));
  check('Files places open and resolved MR threads on their source lines', true);

  await page.locator(lineButton(2)).setTimeout(5000).click();
  await page.keyboard.down('Shift');
  await page.locator(lineButton(3)).setTimeout(5000).click();
  await page.keyboard.up('Shift');
  const draft = '[data-review-draft="line"]';
  const editor = `${draft} textarea`;
  await page.waitForSelector(editor);
  await page.focus(editor);
  const shortcut = async () => {
    await page.keyboard.down('Control');
    await page.keyboard.press('Enter');
    await page.keyboard.up('Control');
  };
  await shortcut();
  check('Ctrl+Enter does not submit an empty line comment',
    await page.$eval(editor, textarea => textarea.value === '') && sourceReviewDiscussions.length === 0);
  await page.type(editor, 'Reviewing a range directly from Files');
  await page.keyboard.press('Enter');
  const commentBody = 'Reviewing a range directly from Files\n![image](/uploads/example/image.png) Second line';
  await page.type(editor, '![image](/uploads/example/image.png) Second line');
  await page.goBack();
  await page.waitForFunction(path => location.pathname === path, {}, mrPath);
  await page.goForward();
  await page.waitForSelector(editor, { visible: true });
  check('Back and forward restore the Files line range and its full Markdown draft',
    await page.$eval(editor, textarea => textarea.value) === commentBody &&
    await page.$eval(draft, form => form.textContent.includes('2–3')));
  await page.focus(editor);
  const request = page.waitForRequest(req => req.method() === 'POST' &&
    req.url().endsWith('/merge_requests/157/discussions'), { timeout: 5000 });
  await shortcut();
  const { body, position } = JSON.parse((await request).postData());
  check('Enter adds a newline and Ctrl+Enter submits the line comment',
    body === commentBody);
  check('Files posts a range to the originating MR with exact paths, refs and line positions',
    position.position_type === 'text' && position.head_sha === 'head-sha' &&
    position.base_sha === 'base-sha' && position.start_sha === 'start-sha' &&
    position.old_path === tsxChange.old_path && position.new_path === tsxChange.new_path &&
    position.old_line === 3 && position.new_line === 3 &&
    position.line_range.start.new_line === 2 && position.line_range.start.old_line === undefined &&
    position.line_range.end.old_line === 3 && position.line_range.end.new_line === 3);
  await page.waitForFunction(() => document.body.textContent.includes('Комментарий отправлен в МР !157.'));
  await page.waitForFunction(() =>
    document.querySelector('main article')?.textContent.includes('Reviewing a range directly from Files'));
  check('the new thread appears in Files immediately after posting', true);
  await page.goBack();
  await page.waitForFunction(path => location.pathname === path, {}, mrPath);
  await page.goForward();
  await page.waitForSelector(lineButton(2), { visible: true });
  check('Back and forward do not restore a submitted Files draft', !(await page.$(editor)));

  await page.locator(lineButton(2)).setTimeout(5000).click();
  await page.type(editor, 'Discard this draft');
  await page.click(`${draft} button::-p-text(Отмена)`);
  await page.waitForSelector(editor, { hidden: true });
  await page.goBack();
  await page.waitForFunction(path => location.pathname === path, {}, mrPath);
  await page.goForward();
  await page.waitForSelector(lineButton(2), { visible: true });
  check('Back and forward do not restore a canceled Files draft', !(await page.$(editor)));

  await page.keyboard.down('Control');
  await page.keyboard.press('f');
  await page.keyboard.up('Control');
  await page.waitForFunction(() => document.activeElement?.getAttribute('aria-label') === 'Найти в файле');
  await page.keyboard.type('platform.set');
  await page.waitForFunction(() => document.querySelector('main article output')?.textContent === '1/2');
  check('in-file search still searches source instead of line numbers or the editor', true);

  await page.$eval(`main a[href^="${mrPath}?"]`, link => link.click());
  await page.waitForFunction(path => location.pathname === path, {}, mrPath);
  await page.waitForFunction(() => document.querySelector('.git-diff')?.textContent.includes('Reviewing a range directly from Files'));
  check('the comment posted in Files is displayed on return to the MR', true);

  const otherRef = new URL(linkedFiles);
  otherRef.searchParams.set('commit', 'unrelated-sha');
  await page.goto(otherRef.href, { waitUntil: 'domcontentloaded' });
  await page.waitForFunction(() => document.body.textContent.includes('Комментарии доступны только для файлов из диффа МРа на соответствующей версии.'));
  check('Files does not allow MR comments on a different revision', !(await page.$(lineButton(2))));

  await page.goto(`${BASE}/repository/1/merge-requests/156`, { waitUntil: 'domcontentloaded' });
  const versions = '.mr-version-select summary:not([aria-disabled="true"])';
  await page.waitForSelector(versions);
  await page.click(versions);
  await page.click('.mr-version-select li:last-child button');
  await page.waitForFunction(selector =>
    new URL(document.querySelector(selector)?.href ?? location.href).searchParams.get('fromMrVersion') === '1',
  {}, openFile);
  await page.locator(openFile).setTimeout(5000).click();
  await page.waitForSelector(lineButton(1), { visible: true });
  await page.locator(lineButton(1)).setTimeout(5000).click();
  await page.type(`${draft} textarea`, 'Comment on a historical MR version');
  const [historicalRequest] = await Promise.all([
    page.waitForRequest(isFileDiscussionPost, { timeout: 5000 }),
    shortcut(),
  ]);
  const historical = JSON.parse(historicalRequest.postData()).position;
  check('Files keeps the selected historical diff version when posting a single line',
    historical.head_sha === 'previous-head-sha' &&
    historical.new_path === generatedPath &&
    historical.new_line === 1 && historical.old_line === undefined && !historical.line_range);
  await page.waitForFunction(() => document.body.textContent.includes('Комментарий отправлен в МР !156.'));

} catch (error) {
  check('posting MR line comments from Files', false, error.stack ?? String(error));
} finally {
  sourceReviewDiscussions.length = 0;
  reviewCommentsEnabled = false;
  showSourceThreadFixtures = false;
}

try {
  await page.goto(`${BASE}/repository/1/merge-requests/159`, { waitUntil: 'networkidle0' });
  await page.waitForSelector('.git-diff > article');
  const findBar = '.git-diff-find-bar';
  check('the diff find bar is hidden until requested', !await page.$(findBar));
  await page.evaluate(() => window.scrollTo(0, 0));
  await page.keyboard.down('Control');
  await page.keyboard.press('f');
  await page.keyboard.up('Control');
  const search = `${findBar} input[aria-label="Поиск по файлам и коду"]`;
  await page.waitForFunction(selector =>
    document.activeElement === document.querySelector(selector) &&
    document.querySelectorAll('input[aria-label="Поиск по файлам и коду"]').length === 1,
  { timeout: 5000 }, search);
  await page.keyboard.type('focus');
  const position = () => page.$eval(findBar, bar => {
    const { top, right, left } = bar.getBoundingClientRect();
    return { top, right, left, position: getComputedStyle(bar).position };
  });
  const before = await position();
  await page.evaluate(() => window.scrollTo(0, 900));
  await page.waitForFunction(() => window.scrollY > 100, { timeout: 3000 });
  const after = await position();
  check('diff search stays on the right below the header while scrolling',
    before.position === 'fixed' && before.left > page.viewport().width / 2 &&
    before.top === await page.$eval('.workbench-header', el => el.getBoundingClientRect().bottom + 8) &&
    JSON.stringify(before) === JSON.stringify(after));
  check('the same search input keeps its query and focus while scrolling',
    await page.$eval(search, input => input.value === 'focus' && input === document.activeElement));
  await page.keyboard.press('Escape');
  await page.waitForSelector(findBar, { hidden: true });

  await page.goto(`${BASE}/repository/1/merge-requests/157`, { waitUntil: 'domcontentloaded' });
  const card = '.git-diff > article:first-child';
  const generatedCard = '.git-diff > article:nth-child(2)';
  const expandButton = `${generatedCard} button[aria-busy="false"]`;
  const copyContentButton = `${card} button[aria-label="копировать содержимое"]`;
  await page.waitForSelector(card);
  await page.waitForSelector(expandButton);
  await page.$eval(card, element => element.scrollIntoView({ block: 'center' }));
  await checkTsxColors(card, 'TSX additions and changed words retain their syntax colors');
  await saveWorkspaceShot('githome-code-diff');
  for (const theme of ['dark', 'light']) {
    await page.mouse.move(0, 0);
    await page.emulateMediaFeatures([
      { name: 'prefers-color-scheme', value: theme },
      { name: 'prefers-reduced-motion', value: 'reduce' },
    ]);
    await page.waitForFunction(dark => document.documentElement.classList.contains('dark') === dark, {}, theme === 'dark');
    const measureContrast = () => page.$eval(card, (element, expandSelector) => {
      const ctx = document.createElement('canvas').getContext('2d', { willReadFrequently: true });
      const luminance = (...colors) => {
        ctx.clearRect(0, 0, 1, 1);
        for (const color of colors) {
          ctx.fillStyle = color;
          ctx.fillRect(0, 0, 1, 1);
        }
        const rgb = Array.from(ctx.getImageData(0, 0, 1, 1).data).slice(0, 3).map(value => {
          const s = value / 255;
          return s <= 0.04045 ? s / 12.92 : ((s + 0.055) / 1.055) ** 2.4;
        });
        return 0.2126 * rgb[0] + 0.7152 * rgb[1] + 0.0722 * rgb[2];
      };
      const contrast = (bg, fg) => (Math.max(bg, fg) + 0.05) / (Math.min(bg, fg) + 0.05);
      const codeColors = [...element.querySelectorAll('.git-diff-code, .git-diff-code .git-diff-token')];
      const styles = [...codeColors, ...element.querySelectorAll('.git-diff-line-num, .git-diff-prefix')]
        .filter(node => node.textContent.trim());
      const minimumContrast = Math.min(...styles.map(node => {
        const style = getComputedStyle(node);
        const bg = style.backgroundColor === 'rgba(0, 0, 0, 0)'
          ? getComputedStyle(node.closest('.git-diff-code')).backgroundColor : style.backgroundColor;
        return contrast(luminance(bg), luminance(style.color));
      }));
      const button = document.querySelector(expandSelector);
      const style = getComputedStyle(button);
      const surface = getComputedStyle(button.parentElement).backgroundColor;
      const header = element.querySelector('header');
      const headerSurface = getComputedStyle(header).backgroundColor;
      const getCopyIconContrast = copyButton => contrast(
          luminance(headerSurface, getComputedStyle(copyButton).backgroundColor),
          luminance(getComputedStyle(copyButton.querySelector('svg')).stroke),
      );
      const copyButtons = [...header.querySelectorAll('button[aria-label^="копировать"]')];
      const hoveredCopyButton = copyButtons.find(copyButton => copyButton.matches(':hover'));
      return {
        minimumContrast,
        brightestCode: Math.max(...codeColors.map(node => luminance(getComputedStyle(node).color))),
        copyIconContrast: Math.min(...copyButtons.map(getCopyIconContrast)),
        hoveredCopyContrast: hoveredCopyButton ? getCopyIconContrast(hoveredCopyButton) : 0,
        buttonContrast: contrast(luminance(surface, style.backgroundColor), luminance(style.color)),
      };
    }, expandButton);
    const { minimumContrast, brightestCode, buttonContrast, copyIconContrast } = await measureContrast();
    check(`diff text, change markers and line numbers retain contrast in ${theme} mode`,
      minimumContrast >= 4.5 && Number.isFinite(minimumContrast), minimumContrast.toFixed(2));
    if (theme === 'dark') {
      check('diff syntax and plain text avoid near-white colors in dark mode',
        brightestCode <= 0.60, brightestCode.toFixed(2));
    }
    check(`expand button text is readable in ${theme} mode`,
      buttonContrast >= 4.5, buttonContrast.toFixed(2));
    await page.hover(copyContentButton);
    const hoverContrast = (await measureContrast()).hoveredCopyContrast;
    check(`diff copy icons stay readable in ${theme} mode, including on hover`,
      Math.min(copyIconContrast, hoverContrast) >= 4.5,
      `${copyIconContrast.toFixed(2)} / ${hoverContrast.toFixed(2)}`);
  }
  await page.emulateMediaFeatures([{ name: 'prefers-color-scheme', value: 'light' }]);
  const originalViewport = page.viewport();
  await page.setViewport({ ...originalViewport, width: 320 });
  check('generated notice keeps the expand button visible without horizontal scrolling at 320px',
    await page.$eval(expandButton, button => {
      const scroll = button.closest('.git-diff-body-scroll');
      const viewport = scroll.getBoundingClientRect();
      const bounds = button.getBoundingClientRect();
      return scroll.scrollWidth === scroll.clientWidth &&
        bounds.left >= viewport.left && bounds.right <= viewport.right;
    }));
  await page.setViewport(originalViewport);
  await page.$eval(expandButton, button => button.focus());
  await page.keyboard.press('Enter');
  await page.waitForSelector(`${generatedCard} .git-diff-code`);
  check('generated file expands from the banner button via the keyboard', !(await page.$(expandButton)));
  await page.$eval(card, element => element.scrollIntoView({ block: 'center' }));
  await page.keyboard.down('Control');
  await page.keyboard.press('f');
  await page.keyboard.up('Control');
  await page.waitForFunction(() => document.activeElement?.getAttribute('aria-label') === 'Поиск по файлам и коду');
  await page.keyboard.type('highlightLabel');
  await checkTsxColors(card, 'a search result preserves syntax colors around the matched text', true);
} catch (error) {
  check('small TSX diff highlighting', false, String(error));
}

try {
  const splitter = '.mr-files-resizer[role="separator"]';
  const sidebarWidth = () => page.$eval('.mr-files-sidebar', el => el.getBoundingClientRect().width);
  const contentWidth = () => page.$eval('.mr-overview-changes', el => el.getBoundingClientRect().width);
  const dragSplitter = async dx => {
    const point = await page.$eval(splitter, handle => {
      const rect = handle.getBoundingClientRect();
      return { x: rect.x + rect.width / 2, y: Math.max(130, rect.y + 20) };
    });
    await page.mouse.move(point.x, point.y);
    await page.mouse.down();
    await page.mouse.move(point.x + dx, point.y, { steps: 8 });
    await page.mouse.up();
  };

  await page.setViewport({ width: 1280, height: 800 });
  await page.goto(`${BASE}/repository/1/merge-requests/159`, { waitUntil: 'domcontentloaded' });
  await page.waitForSelector('.changes-file-tree__nav [data-changes-file-id]');
  const shortWidth = await sidebarWidth();
  filePanePath = 'packages/platform/observability/model/groups/a-very-long-file-name-that-would-otherwise-push-the-diff-off-screen.test.ts';
  await page.goto(`${BASE}/repository/1/merge-requests/157`, { waitUntil: 'domcontentloaded' });
  await page.waitForSelector('.changes-file-tree__nav [data-changes-file-id]');
  const initialSidebar = await sidebarWidth();
  check('the file pane stays at 400px for short names and caps long paths at 425px', shortWidth === 400 && initialSidebar === 425);
  const initialContent = await contentWidth();
  await dragSplitter(80);
  const wide = await sidebarWidth();
  check('dragging the file divider right widens the tree and shrinks the diff',
    wide === initialSidebar + 80 && await contentWidth() === initialContent - 80);
  await dragSplitter(-64);
  const narrower = await sidebarWidth();
  check('dragging the file divider left narrows the tree and expands the diff',
    narrower === wide - 64 && await contentWidth() === initialContent - 16);

  await page.focus(splitter);
  await page.keyboard.press('ArrowRight');
  const keyboardWidth = await sidebarWidth();
  check('the file divider also resizes with the keyboard', keyboardWidth === narrower + 16);
  await page.reload({ waitUntil: 'domcontentloaded' });
  await page.waitForSelector('.changes-file-tree__nav [data-changes-file-id]');
  check('reopening the MR fits the file tree again instead of using the manual width',
    await sidebarWidth() === initialSidebar);

  await page.focus(splitter);
  await page.keyboard.press('Home');
  const min = await page.$eval(splitter, el => Number(el.getAttribute('aria-valuemin')));
  const smallest = await sidebarWidth();
  await page.keyboard.press('End');
  const max = await page.$eval(splitter, el => Number(el.getAttribute('aria-valuemax')));
  check('the separator clamps to its minimum and maximum width',
    smallest === 400 && min === smallest && min < keyboardWidth && max > keyboardWidth && await sidebarWidth() === max);

  await page.setViewport({ width: 390, height: 844 });
  check('mobile review keeps the existing file drawer without the divider',
    await page.$eval(splitter, el => getComputedStyle(el).display) === 'none' &&
    !!await page.$('.mr-mobile-files'));
} catch (error) {
  check('resizable file pane', false, error.stack ?? String(error));
} finally {
  filePanePath = undefined;
}

try {
  await checkProgressiveDiffs();
} catch (error) {
  check('progressive MR file tree and diff search', false, String(error));
}

// A narrow desktop window still has a sticky sidebar rather than a mobile drawer.
{
  const viewport = page.viewport();
  try {
    await page.setViewport({ width: 980, height: 720 });
    await page.goto(`${BASE}/repository/1/merge-requests/155`, { waitUntil: 'domcontentloaded' });
    await page.waitForFunction(() => document.querySelector('.changes-file-tree__count')?.textContent.trim() === '255');
    const tree = '#mr-files-pane .changes-file-tree__nav';
    const bounds = await page.$eval(tree, nav => {
      const { left, bottom } = nav.getBoundingClientRect();
      return { left, bottom, height: innerHeight, scrollable: nav.scrollHeight > nav.clientHeight };
    });
    check('a direct MR link uses the available tree height in a narrow desktop window',
      bounds.scrollable && Math.abs(bounds.height - bounds.bottom) <= 16,
      `tree ends at ${bounds.bottom}px in a ${bounds.height}px viewport`);
    if (bounds.bottom >= bounds.height - 16) {
      const pageOffset = await page.evaluate(() => scrollY);
      await page.mouse.move(bounds.left + 30, bounds.height - 40);
      await page.mouse.wheel({ deltaY: 650 });
      await page.waitForFunction(selector => (document.querySelector(selector)?.scrollTop ?? 0) > 300, {}, tree);
      check('the lower part of the desktop tree scrolls independently of the review',
        await page.evaluate(() => scrollY) === pageOffset);
    }
  } catch (error) {
    check('narrow desktop MR tree', false, String(error));
  } finally {
    await page.setViewport(viewport);
  }
}

// Use a real wheel event and pointer click so scroll capture and hit testing
// run exactly as they do in the application.
try {
  await page.setViewport({ width: 1280, height: 800 });
  await page.goto(`${BASE}/repository/1/merge-requests/155?view=changes`, { waitUntil: 'domcontentloaded' });
  await page.waitForFunction(() => document.querySelectorAll('.git-diff > article').length === 255);
  const tree = '.changes-file-tree__nav';
  await page.waitForSelector(`${tree} [data-changes-file-id]`);
  check('the files tree reaches the viewport bottom before scrolling the MR',
    await page.$eval(tree, nav => Math.abs(nav.getBoundingClientRect().bottom - window.innerHeight) <= 1),
  );
  const mountedRows = await page.$$eval(`${tree} .changes-file-tree__row`, rows => rows.length);
  check('large MR mounts only nearby tree rows', mountedRows < 60, `${mountedRows} rows in the DOM`);
  const copyPath = 'button[aria-label="копировать путь"]';
  const mountedCopyButtons = await page.$$eval(`.git-diff ${copyPath}`, buttons => buttons.length);
  check('large MR does not mount copy controls for off-screen files',
    mountedCopyButtons < 60, `${mountedCopyButtons} copy path buttons in the DOM`);
  for (const [kind, row] of [['folder', 'button[aria-expanded]'], ['file', '[data-changes-file-id]']]) {
    const icon = await page.$eval(`${tree} ${row} .changes-file-tree__row-icon img`, async image => {
      await image.decode().catch(() => {});
      return { loaded: image.naturalWidth > 0, url: image.currentSrc };
    });
    check(`${kind} icon renders on a nested MR route`, icon.loaded, icon.url);
  }

  await waitForWorkspace(false);
  const workspaceTopAtPageStart = await page.$eval(workspace, aside => aside.getBoundingClientRect().top);

  // Start where the sticky tree and diff cards are visible together.
  await page.$eval('.git-diff', diff => window.scrollTo(0, diff.getBoundingClientRect().top + window.scrollY));
  check('the workspace trigger sticks near the top while scrolling an MR',
    await page.$eval(workspace, (aside, initialTop) => {
      const { top } = aside.getBoundingClientRect();
      const header = aside.closest('.workbench-header');
      const stickyTop = Number.parseFloat(getComputedStyle(header).top);
      return window.scrollY > 0 && Math.abs(top - initialTop) < 1 &&
        Math.abs(header.getBoundingClientRect().top - stickyTop) < 1;
    }, workspaceTopAtPageStart),
  );
  const point = await page.$eval(tree, nav => {
    const rect = nav.getBoundingClientRect();
    return { x: rect.left + 35, y: rect.top + 70 };
  });
  await sleep(200);
  const pageOffset = await page.evaluate(() => window.scrollY);
  await page.mouse.move(point.x, point.y);
  await page.mouse.wheel({ deltaY: 4900 });
  await page.waitForFunction(selector => (document.querySelector(selector)?.scrollTop ?? 0) > 1000, {}, tree);
  await sleep(100);
  check('scrolling the files tree leaves the diff fixed', (await page.evaluate(() => window.scrollY)) === pageOffset);

  const thumb = '.os-theme-changes-tree.os-scrollbar-vertical.os-scrollbar-visible .os-scrollbar-handle';
  const handle = await page.waitForSelector(thumb, { visible: true });
  const thumbBox = await handle.boundingBox();
  check('large file tree replaces the native scrollbar with a thin thumb',
    !!thumbBox && Math.abs(thumbBox.width - 6) < 0.5 &&
    await page.$eval(tree, nav => getComputedStyle(nav).scrollbarWidth === 'none'));
  if (!thumbBox) throw new Error('Scrollbar thumb is not visible');
  const scrollBeforeDrag = await page.$eval(tree, nav => nav.scrollTop);
  await page.mouse.move(thumbBox.x + thumbBox.width / 2, thumbBox.y + thumbBox.height / 2);
  await page.mouse.down();
  await page.mouse.move(thumbBox.x + thumbBox.width / 2, thumbBox.y + thumbBox.height / 2 + 20, { steps: 5 });
  await page.mouse.up();
  await page.waitForFunction((selector, before) => document.querySelector(selector).scrollTop > before + 100,
    {}, tree, scrollBeforeDrag);
  const scrollBeforeKey = await page.$eval(tree, nav => {
    nav.focus({ preventScroll: true });
    return nav.scrollTop;
  });
  await page.keyboard.press('ArrowDown');
  await page.waitForFunction((selector, before) => document.querySelector(selector).scrollTop > before,
    {}, tree, scrollBeforeKey);
  check('the custom scrollbar supports drag and native keyboard scrolling without moving the diff',
    (await page.evaluate(() => window.scrollY)) === pageOffset);

  const selectedPath = await page.$eval(tree, nav => {
    const rect = nav.getBoundingClientRect();
    return document.elementFromPoint(rect.left + 90, rect.top + 140)
      ?.closest('[data-changes-file-id]')?.title;
  });
  if (!selectedPath) throw new Error('No visible file at the click position');
  const row = `${tree} [title="${selectedPath}"]`;
  await page.click(row);
  const cardId = `diff-file-${encodeURIComponent(`${selectedPath}\0${selectedPath}`)}`;
  await page.waitForFunction((id, rowSelector) => {
    const card = document.getElementById(id);
    return card && Math.abs(card.getBoundingClientRect().top - parseFloat(getComputedStyle(card).scrollMarginTop)) < 2 &&
      document.querySelector(rowSelector)?.getAttribute('aria-current') === 'true';
  }, { timeout: 6000 }, cardId, row);
  await sleep(200);
  check('click jumps to the exact diff and retains selection', await page.$eval(
    row, button => button.getAttribute('aria-current') === 'true',
  ));

  await page.mouse.move(1150, 420);
  await page.mouse.wheel({ deltaY: 900 });
  await page.waitForFunction(selector => {
    const current = document.querySelector('.changes-file-tree__nav [aria-current="true"]');
    return current && current !== document.querySelector(selector);
  }, { timeout: 6000 }, row);
  check('scrolling the diff updates the active tree row', true);

  const lastPath = largeMrChanges.at(-1).new_path;
  await page.type('.changes-file-tree__search-input', lastPath.split('/').at(-1));
  const lastRow = `${tree} [title="${lastPath}"]`;
  await page.waitForSelector(lastRow);
  check('filtering a virtual file tree preserves keyboard focus',
    await page.$eval('.changes-file-tree__search-input', input => document.activeElement === input));
  await page.click(lastRow);
  await sleep(200);
  check('search and click preserve the last file selection at the bottom', await page.$eval(
    lastRow, button => button.getAttribute('aria-current') === 'true' &&
      document.documentElement.scrollHeight - window.innerHeight - window.scrollY < 2,
  ));
  await checkTsxColors('.git-diff > article:last-child', 'TSX colors appear at the bottom of a 255-file MR');
  const lastCopyButton = `.git-diff > article:last-child ${copyPath}`;
  await page.evaluate(() => {
    Object.defineProperty(navigator.clipboard, 'writeText', {
      configurable: true,
      value: async (text) => { window.copiedDiffPath = text; },
    });
  });
  await page.click(lastCopyButton);
  await page.waitForSelector(`${lastCopyButton}[title="Скопировано"]`);
  check('copy works once an off-screen file is revealed',
    (await page.evaluate(() => window.copiedDiffPath)) === lastPath);

  // Start with the same deferred-body layout on both sides of the switch.
  await page.reload({ waitUntil: 'domcontentloaded' });
  await page.waitForFunction(() => document.querySelectorAll('.git-diff > article').length === 255);
  const anchor = '.git-diff > article:nth-of-type(178)';
  const alignAnchor = offset => page.$eval(anchor, (card, offset) => {
    window.scrollTo({ top: window.scrollY + card.getBoundingClientRect().top - offset, behavior: 'instant' });
  }, offset);
  await alignAnchor(150);
  await page.waitForSelector(`${anchor} .git-diff-body-scroll`);
  await sleep(250);
  await alignAnchor(112);
  await sleep(250);
  await page.$eval(tree, nav => { nav.scrollTop = 1150; });
  const previous = await page.$eval(anchor, el => el.getBoundingClientRect().top);
  await page.click('.workbench-tab-target[title$=" · TSX MR"]');
  await page.waitForFunction(() => location.pathname.endsWith('/merge-requests/157'));
  await page.click('.workbench-tab-target[title$=" · Large MR"]');
  await page.waitForFunction((anchor, tree, previous) =>
    Math.abs(document.querySelector(anchor)?.getBoundingClientRect().top - previous) < 4 &&
    Math.abs(document.querySelector(tree)?.scrollTop - 1150) < 3,
  { timeout: 6500 }, anchor, tree, previous);
  check('switching a 255-file MR restores both the diff and the file tree positions', true);

} catch (error) {
  check('large MR tree navigation', false, String(error));
}

{
  const viewport = page.viewport();
  const mobileHeight = 844;
  try {
    await page.setViewport({ width: 390, height: mobileHeight, isMobile: true, hasTouch: true });
    await page.goto(`${BASE}/repository/1/merge-requests/155`, { waitUntil: 'domcontentloaded' });
    await page.waitForFunction(() => document.querySelector('.changes-file-tree__count')?.textContent.trim() === '255',
      { timeout: 6000 });
    await page.tap('.mr-mobile-files');
    const tree = '#mr-files-pane .changes-file-tree__nav';
    await page.waitForFunction(() => document.querySelector('#mr-files-pane')?.getBoundingClientRect().left === 0);
    await page.waitForSelector(`${tree} [aria-current="true"]`, { timeout: 5000 });
    check('the mobile drawer uses the full screen for a long file tree', await page.$eval(tree, nav =>
      nav.scrollHeight > nav.clientHeight && nav.getBoundingClientRect().bottom >= innerHeight - 16));
    const point = await page.$eval(tree, nav => {
      nav.scrollTop = 0;
      const rect = nav.getBoundingClientRect();
      return { x: rect.left + 80, y: rect.top + 80 };
    });
    const pageOffset = await page.evaluate(() => scrollY);
    await swipe(page, point.x, mobileHeight - 100, point.x, point.y);
    await page.waitForFunction(tree => document.querySelector(tree)?.scrollTop > 300, { timeout: 5000 }, tree);
    check('touch scrolling a long mobile file tree leaves the review in place',
      await page.evaluate(() => scrollY) === pageOffset);

    // Changing a review control refreshes the tree props, not the active file.
    // The already-open drawer must not jump to that file again.
    const autoReview = '#mr-files-pane .auto-review-toggle';
    const previousAutoReview = await page.$eval(autoReview, el => el.getAttribute('aria-checked'));
    await page.$eval(tree, nav => nav.scrollTo({ top: 1400, behavior: 'instant' }));
    await page.waitForFunction(selector => {
      const nav = document.querySelector(selector);
      return nav && !nav.querySelector('[aria-current="true"]');
    }, { timeout: 5000 }, tree);
    await page.$eval(autoReview, el => el.click());
    await page.waitForFunction((selector, previous) =>
      document.querySelector(selector)?.getAttribute('aria-checked') !== previous,
    { timeout: 5000 }, autoReview, previousAutoReview);
    await sleep(150);
    check('updating review controls does not pull the open drawer back to the active file',
      await page.$eval(tree, nav => nav.scrollTop > 900) &&
      await page.evaluate(() => scrollY) === pageOffset);
    await page.$eval(autoReview, el => el.click());
  } catch (error) {
    check('large MR mobile drawer', false, String(error));
  } finally {
    await page.setViewport(viewport);
  }
}

try {
  await resetSnapshots();
  reviewCommentsEnabled = true;
  await page.goto(`${BASE}/repository/1/merge-requests/157`, { waitUntil: 'domcontentloaded' });
  await page.waitForSelector('.workbench-tab-target[title$=" · TSX MR"]');
  await page.goto(`${BASE}/repository/1/merge-requests/159`, { waitUntil: 'domcontentloaded' });
  const target = await checkLongDiffSearch();

  await page.$eval(`${target} button[title="Оставить комментарий"]`, button => button.click());
  await page.waitForFunction(() => {
    const editor = document.querySelector('.diff-viewport textarea[placeholder="Напишите комментарий..."]');
    const rect = editor?.getBoundingClientRect();
    return rect && rect.top >= 0 && rect.bottom <= innerHeight;
  }, { timeout: 6000 });
  check('inline comment editor scrolls into view in a virtualized diff', true);

  const inline = '[data-review-draft="line"] textarea';
  const file = '[data-review-draft="file"] textarea';
  const openTab = async iid => {
    const title = { 157: 'TSX MR', 159: 'Long diff' }[iid];
    await page.click(`.workbench-tab-target[title$=" · ${title}"]`);
    await page.waitForFunction(iid => location.pathname.endsWith(`/merge-requests/${iid}`), {}, iid);
  };
  const snapshot = selector => page.$eval(selector, element => ({
    y: element.getBoundingClientRect().top, scroll: window.scrollY,
  }));
  const waitForDraft = (selector, body, position) => page.waitForFunction(
    (selector, body, position) => {
      const editor = document.querySelector(selector);
      return editor?.value === body && Math.abs(editor.getBoundingClientRect().top - position.y) < 4;
    }, { timeout: 6500 }, selector, body, position,
  );

  await page.type(inline, 'Draft on a virtualized line');
  const inlinePosition = await snapshot(inline);
  await openTab(157);
  await page.waitForSelector('.git-diff > article:first-child header');
  check('a different MR does not show the inline draft', !(await page.$(inline)));
  await page.locator('.git-diff > article:first-child header ::-p-xpath(.//button[normalize-space(.)="Комментарий к файлу"])').setTimeout(5000).click();
  await page.waitForSelector(file, { visible: true });
  await page.type(file, 'File draft on a different MR');
  const treeSearch = '.changes-file-tree__search-input';
  await page.type(treeSearch, 'packages');
  await page.click('[role="switch"][aria-label="Автоотметка просмотренных файлов"]');
  await page.$eval(file, element => element.scrollIntoView({ block: 'center', behavior: 'instant' }));
  const filePosition = await snapshot(file);

  await openTab(159);
  await waitForDraft(inline, 'Draft on a virtualized line', inlinePosition);
  check('returning to the MR restores the inline draft and exact editor position', inlinePosition.scroll > 900);
  await openTab(157);
  await waitForDraft(file, 'File draft on a different MR', filePosition);
  check('returning to the other MR restores its independent file draft and scroll',
    Math.abs((await snapshot(file)).scroll - filePosition.scroll) < 4);
  check('the MR also restores its file search and auto-review setting',
    await page.$eval(treeSearch, input => input.value) === 'packages' &&
    !!await page.$('[role="switch"][aria-label="Автоотметка просмотренных файлов"][aria-checked="true"]'));

  await page.$eval('.mr-overview-segments', panel =>
    [...panel.querySelectorAll('button')].find(button => button.textContent.includes('Обсуждение')).click());
  const general = '.mr-overview-content textarea';
  await page.waitForSelector(general, { visible: true });
  await page.type(general, 'General review draft');
  await openTab(159);
  await openTab(157);
  await page.waitForFunction(selector => document.querySelector(selector)?.value === 'General review draft', {}, general);
  check('the selected discussion panel and its general draft also survive tab switching', true);

} catch (error) {
  check('virtualized diff navigation', false, String(error));
} finally {
  reviewCommentsEnabled = false;
}

try {
  inlineThreadLayout = true;
  reviewCommentsEnabled = true;
  const scroll = '.git-diff-body-scroll';
  const thread = `${scroll} .git-diff-discussion:has(button[aria-label="Редактировать комментарий"])`;
  const avatar = '.git-diff-line-thread-avatars button';
  const setCodeWrap = async (enabled) => {
    await page.click('button[aria-label="Настройки"]');
    await page.locator('dialog[open] nav button::-p-text(Просмотр кода)').setTimeout(5000).click();
    const checkbox = 'dialog[open] section[aria-labelledby="settings-code"] input[type="checkbox"]';
    await page.waitForSelector(checkbox, { visible: true });
    check('code settings contain one wrap option', await page.$$eval(checkbox, inputs =>
      inputs.length === 1 && inputs[0].labels[0].textContent.includes('Перенос длинных строк')));
    if (await page.$eval(checkbox, input => input.checked) !== enabled) {
      await page.click(checkbox);
    }
    await page.click('dialog[open] button[aria-label="Закрыть настройки"]');
    await page.waitForFunction((selector, enabled) => {
      const viewports = [...document.querySelectorAll(selector)];
      return viewports.length > 0 && viewports.every(el => el.hasAttribute('data-wrap-code') === enabled);
    }, { timeout: 5000 }, scroll, enabled);
  };
  const inspect = () => page.$eval(thread, el => {
    const viewport = el.closest('.git-diff-body-scroll');
    const rows = viewport.querySelector('.git-diff-virtual-rows');
    const bounds = viewport.getBoundingClientRect();
    const rect = el.getBoundingClientRect();
    const markdown = el.querySelector('.gitlab-markdown');
    const buttons = [...el.querySelectorAll('button')].map(button => ({
      text: button.getAttribute('aria-label') || button.textContent.trim(),
      rect: button.getBoundingClientRect(),
    }));
    return {
      viewportHeight: viewport.clientHeight - parseFloat(getComputedStyle(viewport).paddingBlockStart),
      virtualHeight: rows?.getBoundingClientRect().height,
      codeOverflows: viewport.scrollWidth > viewport.clientWidth + 500,
      codeFits: viewport.scrollWidth <= viewport.clientWidth + 1,
      threadFits: rect.left >= bounds.left - 1 && rect.right <= Math.min(bounds.right, innerWidth) + 1,
      markdownFits: markdown.scrollWidth <= markdown.clientWidth + 1,
      visibleButtons: buttons.filter(({ rect }) => rect.width > 0 &&
        rect.left >= bounds.left && rect.right <= Math.min(bounds.right, innerWidth) + 1).map(({ text }) => text),
    };
  });
  const expected = ['Редактировать комментарий', 'Удалить комментарий', 'Ответить', 'Свернуть тред', 'Открыть тред'];

  for (const [iid, width] of [[157, 1280], [159, 1280], [157, 390], [159, 320]]) {
    await page.setViewport({ width, height: 800 });
    await page.goto(`${BASE}/repository/1/merge-requests/${iid}`, { waitUntil: 'domcontentloaded' });
    await page.waitForSelector(avatar, { visible: true });
    await page.click(avatar);
    await page.waitForSelector(`${thread} .gitlab-markdown`);

    if (width < 640) {
      const header = '.git-diff-file-header';
      check(`diff actions fit a compact header at ${width}px`, await page.$eval(header, el =>
        el.offsetHeight <= 84 && el.scrollWidth <= el.clientWidth + 1));
      check(`no per-file wrap controls at ${width}px`,
        !(await page.$(`${header} button[aria-label="Перенос длинных строк"]`)));
      if (iid === 159) {
        check('mobile new files omit the empty old line numbers', await page.$eval(
          `${scroll} .git-diff-line-num--old-border`, el => el.getBoundingClientRect().width === 0));
      }
    }

    for (const offset of [0, 900]) {
      await page.$eval(scroll, (el, left) => { el.scrollLeft = left; }, offset);
      await sleep(80);
      const result = await inspect();
      if (iid === 159 && offset === 0) {
        check(`virtualized diff fits above the horizontal scrollbar at ${width}px`,
          Math.abs(result.viewportHeight - result.virtualHeight) <= 1, JSON.stringify(result));
      }
      check(`inline discussion !${iid} fits at ${width}px after scrolling ${offset}px`,
        result.codeOverflows && result.threadFits && result.markdownFits &&
        expected.every(label => result.visibleButtons.includes(label)), JSON.stringify(result));
    }

    if (iid === 159) {
      check(`virtualized diff row backgrounds fill the scrolled viewport at ${width}px`,
        await page.$eval(scroll, el => {
          el.scrollLeft = el.scrollWidth;
          const right = el.getBoundingClientRect().left + el.clientWidth;
          const cells = [...el.querySelectorAll('.git-diff-code--added')];
          return el.scrollLeft > 0 && cells.length > 1 &&
            cells.every(cell => cell.getBoundingClientRect().right >= right - 1);
        }));
    }

    await setCodeWrap(true);
    const wrapped = await inspect();
    if (iid === 159) {
      check(`virtualized diff height follows wrapped rows at ${width}px`,
        Math.abs(wrapped.viewportHeight - wrapped.virtualHeight) <= 1, JSON.stringify(wrapped));
    }
    check(`global setting wraps diff !${iid} and keeps discussions in view at ${width}px`,
      wrapped.codeFits && wrapped.threadFits && wrapped.markdownFits &&
      expected.every(label => wrapped.visibleButtons.includes(label)), JSON.stringify(wrapped));
    if (width === 320) {
      await page.reload({ waitUntil: 'domcontentloaded' });
      await page.waitForSelector(`${scroll}[data-wrap-code]`, { timeout: 5000 });
      check('code wrap preference survives reload', true);
    }
    await setCodeWrap(false);
  }

  await page.goto(`${BASE}/repository/1/merge-requests/157`, { waitUntil: 'domcontentloaded' });
  await page.locator('.mr-overview-segments button::-p-text(Обсуждение)').setTimeout(5000).click();
  const general = '::-p-xpath(//p[normalize-space(.)="General thread for folding"]/ancestor::*[self::article or self::section][.//button[@aria-expanded="true"]][1]//button[@aria-expanded="true"])';
  const waitGeneral = present => page.waitForFunction(present =>
    [...document.querySelectorAll('.mr-overview-content p')]
      .some(el => el.textContent === 'General thread for folding') === present, { timeout: 5000 }, present);
  await waitGeneral(true);
  const collapseGeneral = await page.waitForSelector(general, { timeout: 5000 });
  const generalThread = await collapseGeneral.evaluateHandle(button => button.closest('.mr-discussion-thread, section'));
  await collapseGeneral.click();
  await waitGeneral(false);
  const showGeneral = await generalThread.$('button.mr-discussion-toggle[aria-expanded="false"]');
  await showGeneral.click();
  await waitGeneral(true);
  check('the unresolved thread in the discussion panel collapses and expands', true);
} catch (error) {
  check('inline discussion stays within the diff viewport', false, error.stack ?? String(error));
} finally {
  inlineThreadLayout = false;
  reviewCommentsEnabled = false;
  await page.setViewport({ width: 1280, height: 800 });
}

try {
  await resetSnapshots();
  imageRequests.length = 0;
  await page.goto(`${BASE}/repository/1/merge-requests/156`, { waitUntil: 'domcontentloaded' });
  await page.waitForFunction(() => document.querySelectorAll('.git-diff > article').length === 3);
  const getImagePanels = async (index, widths) => {
    const selector = `.git-diff > article:nth-child(${index + 1})`;
    await page.$eval(selector, card => card.scrollIntoView({ block: 'center' }));
    await page.waitForFunction((selector, widths) => {
      const figures = [...document.querySelectorAll(`${selector} figure`)];
      const labels = figures.map(figure => figure.querySelector('figcaption')?.textContent);
      if (labels.join(',') !== 'Было,Стало') return false;
      return figures.every((figure, side) => widths[side]
        ? figure.querySelector('img')?.naturalWidth === widths[side]
        : figure.textContent.includes('Файл отсутствует'));
    }, { timeout: 6000 }, selector, widths);
    return page.$eval(selector, card => !card.querySelector('[data-diff-row-id]'));
  };

  check('renamed PNG compares both GitLab snapshots with no binary diff lines', await getImagePanels(0, [4, 8]));
  check('added JPEG shows only the new snapshot', await getImagePanels(1, [null, 7]));
  check('deleted PNG shows only the old snapshot', await getImagePanels(2, [4, null]));
  check('image diff fetches only existing paths at the correct SHAs', imageRequests.length === imageResponses.size &&
    [...imageResponses.keys()].every(key => imageRequests.includes(key)), imageRequests.join(', '));

  const firstImageDiff = '.git-diff > article:first-child';
  const beforeButton = `${firstImageDiff} button[aria-label="Открыть изображение «Было»"]`;
  const afterButton = `${firstImageDiff} button[aria-label="Открыть изображение «Стало»"]`;
  const viewer = 'dialog[open][aria-label^="Было"]';
  await page.$eval(firstImageDiff, card => card.scrollIntoView({ block: 'center' }));
  await waitForWorkspace(false);
  await page.click(`${beforeButton} img`);
  await page.waitForSelector(`${viewer} button[aria-label="Приблизить"]:enabled`);
  const viewedImage = () => page.$eval(`${viewer} img`, image => ({
    url: image.src, width: image.getBoundingClientRect().width,
  }));
  const initial = await viewedImage();
  check('click opens the original before image', initial.url === await page.$eval(`${beforeButton} img`, image => image.src));
  await page.click(`${viewer} button[aria-label="Приблизить"]`);
  await page.waitForFunction(selector => document.querySelector(`${selector} output`)?.textContent === '125%', {}, viewer);
  check('zoom button enlarges the image itself', (await viewedImage()).width > initial.width);
  const center = await page.$eval(`${viewer} [role="region"]`, region => {
    const rect = region.getBoundingClientRect();
    return { x: rect.left + rect.width / 2, y: rect.top + rect.height / 2 };
  });
  await page.mouse.move(center.x, center.y);
  await page.mouse.wheel({ deltaY: -120 });
  await page.waitForFunction(selector => document.querySelector(`${selector} output`)?.textContent === '156%', {}, viewer);
  await page.click(`${viewer} button[aria-label="Исходный размер"]`);
  await page.waitForFunction(selector => document.querySelector(`${selector} output`)?.textContent === '100%', {}, viewer);
  check('wheel zoom and original image scale work', true);
  await page.keyboard.press('Escape');
  await page.waitForSelector(viewer, { hidden: true });
  check('Escape closes the viewer and returns focus to the preview', await page.$eval(
    beforeButton, button => button === document.activeElement,
  ));
  await page.click(`${afterButton} img`);
  const afterViewer = 'dialog[open][aria-label^="Стало"]';
  await page.waitForSelector(afterViewer);
  check('the other side opens the after image', await page.$eval(`${afterViewer} img`, image => image.src) ===
    await page.$eval(`${afterButton} img`, image => image.src));
  await page.click(`${afterViewer} button[aria-label="Закрыть изображение"]`);
  await page.waitForSelector(afterViewer, { hidden: true });
} catch (error) {
  check('image diff previews', false, String(error));
}

try {
  const mrUrl = `${BASE}/repository/1/merge-requests/157`;
  await enableReviewNoteSync();
  const changes = [tsxChange, generatedChange];
  const fileKey = index => encodeURIComponent(`${changes[index - 1].old_path}\0${changes[index - 1].new_path}`);
  const card = index => `[id="diff-file-${fileKey(index)}"]`;
  const button = index => `${card(index)} header [data-diff-review-toggle]`;
  const stack = '[data-diff-reviewed-stack]';
  const summary = `${stack} > summary`;
  const waitForReview = (index, checked) => page.waitForSelector(
    `${button(index)}[aria-pressed="${checked}"]:enabled`, { timeout: 5000 },
  );
  const waitForSavedReview = (index, checked) => page.waitForSelector(
    `${button(index)}[aria-pressed="${checked}"]:not([aria-busy]):enabled`, { timeout: 5000 },
  );
  const firstDiff = card(1);
  const expandReviewed = `${firstDiff} header button[aria-expanded][aria-label="Развернуть файл"]`;
  const collapseReviewed = `${firstDiff} header button[aria-expanded][aria-label="Свернуть файл"]`;
  const diffBody = `${firstDiff} .git-diff-body-scroll`;
  const hasReviewedAccent = index => page.$eval(
    `${card(index)} .git-diff-file-reviewed-mark`,
    mark => getComputedStyle(mark).display !== 'none' &&
      getComputedStyle(mark.closest('header')).backgroundImage.startsWith('linear-gradient'),
  );
  await page.goto(mrUrl, { waitUntil: 'domcontentloaded' });
  await waitForReview(1, false);
  await waitForReview(2, false);
  await page.waitForSelector(diffBody, { visible: true });
  await page.click(collapseReviewed);
  await page.waitForSelector(diffBody, { hidden: true });
  await waitForReview(1, false);
  await page.$eval(expandReviewed, element => element.focus());
  await page.keyboard.press('Enter');
  await page.waitForSelector(diffBody, { visible: true });
  await waitForReview(1, false);
  check('an unread file can be collapsed and reopened without changing its review status', reviewWrites.length === 0);
  const stackReplacesFile = await page.evaluate(async (first, second, summarySelector) => {
    const firstButton = document.querySelector(first);
    firstButton.focus();
    firstButton.click();
    await new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(resolve)));
    const summary = document.querySelector(summarySelector);
    const unreviewed = document.querySelector(second).closest('article');
    const rect = summary?.getBoundingClientRect();
    const replacesFile = Boolean(rect && rect.top >= 0 && rect.bottom <= innerHeight &&
      document.activeElement === summary &&
      (summary.compareDocumentPosition(unreviewed) & Node.DOCUMENT_POSITION_FOLLOWING));
    document.querySelector(second).click();
    return replacesFile;
  }, button(1), button(2), summary);
  check('marking a file leaves the focused reviewed stack visible before the next unread file', stackReplacesFile);
  await waitForReview(1, true);
  await waitForReview(2, true);
  await page.waitForSelector(`${stack}:not([open])`);
  check('two reviewed files collapse into one layered summary row',
    await page.$eval(summary, element => {
      const stack = element.parentElement;
      const cards = [...stack.parentElement.querySelectorAll(':scope > article')];
      return element.textContent.includes('Просмотренные файлы') &&
        element.textContent.includes('2') &&
        cards.length === 2 && cards.every(card => !card.getClientRects().length) &&
        getComputedStyle(stack, '::before').content !== 'none' &&
        getComputedStyle(stack, '::after').content !== 'none';
    }));
  await page.$eval(summary, element => element.focus());
  await page.keyboard.press('Enter');
  await page.waitForSelector(card(2), { visible: true });
  await page.waitForSelector(expandReviewed, { visible: true });
  await page.waitForSelector(diffBody, { hidden: true, timeout: 5000 });
  await page.click(expandReviewed);
  await page.waitForSelector(diffBody, { visible: true, timeout: 5000 });
  await waitForReview(1, true);
  await page.click(collapseReviewed);
  await page.waitForSelector(diffBody, { hidden: true, timeout: 5000 });
  check('reviewing collapses the diff and the header can reopen it without clearing the mark', true);
  check('the reviewed gradient follows the rounded corners of a collapsed card',
    await page.$eval(`${firstDiff} header`, header => {
      const { borderBottomLeftRadius, borderBottomRightRadius, borderBottomWidth } = getComputedStyle(header);
      const cardStyle = getComputedStyle(header.parentElement);
      const innerRadius = parseFloat(cardStyle.borderBottomLeftRadius) - parseFloat(cardStyle.borderBottomWidth);
      return innerRadius > 0 && borderBottomWidth === '0px' &&
        parseFloat(borderBottomLeftRadius) === innerRadius && parseFloat(borderBottomRightRadius) === innerRadius;
    }));
  check('reviewed files get a gradient and checkmark by their path',
    await hasReviewedAccent(1) && await hasReviewedAccent(2));
  await waitForSavedReview(1, true);
  await waitForSavedReview(2, true);
  const payload = reviewedFileRecords(reviewNote.body);
  check('reviewing two files quickly saves them together in one request', reviewWrites.length === 1 &&
    reviewNote.body.startsWith('👀\n\n') && payload?.length === 2 &&
    payload[0].path === tsxChange.new_path && payload[1].path === generatedChange.new_path &&
    payload.every(file => file.commit === reviewHead && /^[0-9a-f]{64}$/.test(file.fingerprint)));

  await page.reload({ waitUntil: 'domcontentloaded' });
  await waitForReview(1, true);
  await waitForReview(2, true);
  await page.waitForSelector(`${stack}:not([open])`);
  await page.click(`[data-changes-file-id="${fileKey(1)}"]`);
  await page.waitForSelector(`${stack}[open]`);
  await page.waitForSelector(expandReviewed, { visible: true, timeout: 5000 });
  await page.waitForSelector(diffBody, { hidden: true, timeout: 5000 });
  check('the stack is restored after reload and clicking the file tree reveals a reviewed file', true);
  await page.click(summary);
  await page.waitForSelector(`${stack}:not([open])`);
  await page.click('.mr-overview-changes-head [aria-label="Поиск по коду"]');
  await page.waitForFunction(() => document.activeElement?.getAttribute('aria-label') === 'Поиск по файлам и коду', { timeout: 5000 });
  await page.keyboard.type(tsxChange.new_path.split('/').at(-1));
  await page.waitForSelector(`${stack}[open]`);
  check('a search match on a reviewed path opens the stack', true);

  reviewHead = 'new-head-sha';
  reviewPatch = reviewPatch.replace('visible', 'updated');
  await page.reload({ waitUntil: 'domcontentloaded' });
  await waitForReview(1, false);
  await waitForReview(2, true);
  check('the reviewed accent disappears when the diff changes',
    !await hasReviewedAccent(1) && await hasReviewedAccent(2));
  check('a new commit clears only the mark for the modified diff', reviewWrites.length === 1);

  await page.click(summary);
  await (await waitForReview(2, true)).click();
  await page.waitForSelector(stack, { hidden: true });
  await waitForSavedReview(2, false);
  await page.reload({ waitUntil: 'domcontentloaded' });
  await waitForReview(2, false);
  check('manually clearing a mark updates the same note and persists after reload',
    reviewWrites.length === 2 && reviewWrites[1] === 'PUT' && !reviewNote.body.includes(generatedChange.new_path));
} catch (error) {
  check('reviewed file marks are synchronized with GitLab', false, error.stack ?? String(error));
} finally {
  await disableReviewNoteSync();
  reviewHead = 'head-sha';
  reviewPatch = tsxChange.diff;
  reviewNote = undefined;
  await page.goto(`${BASE}/repository/1/merge-requests/156`, { waitUntil: 'domcontentloaded' });
  await page.waitForSelector('.git-diff > article:first-child');
}

try {
  const diff = path => `[id="diff-file-${encodeURIComponent(`${path}\0${path}`)}"]`;
  const codeDiff = diff(tsxChange.new_path);
  const generatedDiff = diff(generatedPath);
  const grouped = '[aria-label="Группировать файлы по назначению"]';
  const hide = group => `[aria-label="Скрыть группу «${group}»"]`;
  const show = group => `[aria-label="Показать группу «${group}»"]`;

  await page.goto(`${BASE}/repository/1/merge-requests/157`, { waitUntil: 'domcontentloaded' });
  await page.waitForSelector(codeDiff);
  await page.click(grouped);

  const hideCode = hide('Исходники');
  await page.waitForSelector(hideCode);
  const expand = '.changes-file-tree__category:has(' + hideCode + ') .changes-file-tree__category-expand';
  await page.click(expand);
  check('collapsing a group keeps its diff visible',
    (await page.$eval(expand, button => button.getAttribute('aria-expanded'))) === 'false' &&
    Boolean(await page.$(codeDiff)));

  await page.click(hideCode);
  await page.waitForSelector(codeDiff, { hidden: true });
  check('hiding a group removes only its diffs', Boolean(await page.$(generatedDiff)));

  await page.click(hide('Сгенерированные файлы'));
  await page.waitForSelector(generatedDiff, { hidden: true });
  await page.waitForFunction(() => document.querySelector('.git-diff')?.textContent.includes('Все группы файлов скрыты'));
  check('hiding all groups explains how to restore the diff list', true);

  await page.reload({ waitUntil: 'domcontentloaded' });
  await page.waitForSelector(show('Исходники'));
  await page.waitForSelector(show('Сгенерированные файлы'));
  await page.waitForFunction(() => document.querySelector('.git-diff')?.textContent.includes('Все группы файлов скрыты'));
  check('hidden file groups are restored after reload', true);

  await page.click(show('Исходники'));
  await page.waitForSelector(codeDiff);
  check('showing one group restores only its diffs', !(await page.$(generatedDiff)));

  await page.reload({ waitUntil: 'domcontentloaded' });
  await page.waitForSelector(codeDiff);
  await page.waitForSelector(show('Сгенерированные файлы'));
  check('a group shown again stays visible after reload', !(await page.$(generatedDiff)));

  await page.click(grouped);
  await page.waitForSelector(generatedDiff);
  check('disabling grouping restores all diffs', true);

  await page.click(grouped);
  await page.waitForSelector(show('Сгенерированные файлы'));
  await page.click(show('Сгенерированные файлы'));
  await page.waitForSelector(generatedDiff);
  await page.click(grouped);
} catch (error) {
  check('file group visibility', false, String(error));
} finally {
  await page.evaluate(() => localStorage.removeItem('githome:changes-file-tree:group-by-category'));
}

await runAutoReviewComments();

try {
  await enableReviewNoteSync();
  const mrUrl = `${BASE}/repository/1/merge-requests/157`;
  const first = `[id="diff-file-${encodeURIComponent(`${tsxChange.old_path}\0${tsxChange.new_path}`)}"]`;
  const second = `[id="diff-file-${encodeURIComponent(`${generatedChange.old_path}\0${generatedChange.new_path}`)}"]`;
  const toggle = '[role="switch"][aria-label="Автоотметка просмотренных файлов"]';
  const stack = '[data-diff-reviewed-stack]';
  const button = `${first} [data-diff-review-toggle]`;
  const viewed = `${button}[aria-pressed="true"]:not([aria-busy])`;
  const body = `${first} .git-diff-body-scroll`;
  const isUnread = async () => (await page.$eval(button, el => el.getAttribute('aria-pressed'))) === 'false';
  const finishPause = 2_500;
  const viewedButtonLayout = () => page.$eval(button, el => {
    const rect = el.getBoundingClientRect();
    const icon = el.querySelector('svg').getBoundingClientRect();
    return {
      x: rect.x,
      width: rect.width,
      height: rect.height,
      centered: Math.abs((icon.left + icon.right) - (rect.left + rect.right)) < 2,
    };
  });
  const goNearEnd = () => page.evaluate(() =>
    window.scrollTo({ top: document.documentElement.scrollHeight, behavior: 'instant' }),
  );

  const readLongDiff = async () => {
    const { start, end, step } = await page.$eval(first, card => {
      const rect = card.getBoundingClientRect();
      const top = parseFloat(getComputedStyle(card).scrollMarginTop) || 0;
      return { start: window.scrollY + rect.top - top, end: window.scrollY + rect.bottom, step: innerHeight / 2 };
    });
    for (let y = start; y < end; y += step) {
      await page.evaluate(top => window.scrollTo({ top, behavior: 'instant' }), y);
      // After jumping back from the end, start the dwell time once the first rows mount.
      if (y === start) await page.waitForSelector(`${body} [data-index="0"]`);
      await sleep(900); // Hold each overlapping part of the virtualized diff on screen.
    }
    await goNearEnd();
  };

  reviewPatch = longDiffChange.diff;
  reviewCommentsEnabled = true;
  await page.bringToFront();
  await page.emulateMediaFeatures([{ name: 'prefers-reduced-motion', value: 'no-preference' }]);
  await page.goto(mrUrl, { waitUntil: 'domcontentloaded' });
  await page.waitForSelector(`.changes-file-tree__header ${toggle}[aria-checked="false"]`, { visible: true });
  const switchAnimation = () => page.$eval(toggle, button => getComputedStyle(button).animationName);
  check('auto-review switch is still when off', await switchAnimation() === 'none');
  await page.click(toggle);
  await page.waitForSelector(`${toggle}[aria-checked="true"]`);
  check('auto-review switch pulses when on', await switchAnimation() === 'auto-review-blink');
  await page.emulateMediaFeatures([{ name: 'prefers-reduced-motion', value: 'reduce' }]);
  check('auto-review switch stays still with reduced motion', await switchAnimation() === 'none');
  await page.emulateMediaFeatures([{ name: 'prefers-reduced-motion', value: 'no-preference' }]);

  await page.waitForSelector(`${first}[data-diff-auto-reviewable="true"]`);
  await goNearEnd();
  await sleep(finishPause);
  check('jumping past changed rows does not auto-review a virtualized diff', await isUnread());

  await readLongDiff();
  await page.waitForSelector(viewed, { timeout: 6_000 });
  check('a full pass saves the viewed mark without moving the diff into a stack',
    reviewNote?.body.includes(tsxChange.new_path) &&
    !!(await page.$(body)) && !(await page.$(stack)) &&
    !!(await page.$(`${second} [data-diff-review-toggle][aria-pressed="false"]`)));

  // Leave the MR and return through the same app, not just a full reload.
  await page.click(`${first} header a[title="Открыть файл в разделе «Файлы»"]`);
  const backToMr = 'main a[href^="/repository/1/merge-requests/157?"]';
  await page.waitForSelector(backToMr, { visible: true });
  await page.click(backToMr);
  await page.waitForSelector(`${stack}:not([open])`, { visible: true });
  await page.waitForSelector(`${first}[data-diff-in-reviewed-stack]`);
  check('reopening the MR puts only the previously viewed file in the stack',
    !(await page.$(`${second}[data-diff-in-reviewed-stack]`)));
  await page.click(`${stack} summary`);
  await page.locator(`${first} header button[aria-label="Развернуть файл"]`).setTimeout(5000).click();
  await page.waitForSelector(body, { visible: true });
  await sleep(finishPause);
  check('a reopened viewed file stays expanded', !!(await page.$(body)));

  reviewNote = undefined;
  reviewPatch = tsxChange.diff;
  reviewIncludeGenerated = false;
  await page.reload({ waitUntil: 'domcontentloaded' });
  await page.waitForSelector(`${button}[aria-pressed="false"]:enabled`);
  const comment = `${first} textarea[placeholder="Оставьте комментарий к файлу"]`;
  await page.click(toggle);
  await page.click(`${first} header ::-p-xpath(.//button[normalize-space(.)="Комментарий к файлу"])`);
  await page.waitForSelector(comment, { visible: true });
  await goNearEnd();
  await sleep(finishPause);
  check('an open editor prevents a short diff from being marked', await isUnread());

  await page.click(`${first} header ::-p-xpath(.//button[normalize-space(.)="Скрыть комментарий"])`);
  await page.waitForSelector(comment, { hidden: true });
  await goNearEnd();
  const buttonBeforeMark = await viewedButtonLayout();
  const beforeMark = await page.$eval(first, card => ({ y: window.scrollY, top: card.getBoundingClientRect().top }));
  await page.waitForSelector(viewed, { visible: true, timeout: 6_000 });
  check('the final short diff is marked in place without changing the scroll position',
    await page.$eval(first, (card, before) =>
      card.querySelector('.git-diff-body-scroll') &&
      Math.abs(window.scrollY - before.y) < 2 && Math.abs(card.getBoundingClientRect().top - before.top) < 2,
    beforeMark) && !(await page.$(stack)));

  const buttonAfterMark = await viewedButtonLayout();
  check('the viewed button stays square and centered without shifting when marked',
    buttonBeforeMark.width === buttonBeforeMark.height && buttonBeforeMark.centered &&
    JSON.stringify(buttonBeforeMark) === JSON.stringify(buttonAfterMark));

  const collapse = 'button::-p-text(Свернуть просмотренные)';
  await page.locator(collapse).click();
  await page.waitForSelector(`${stack}:not([open])`, { visible: true });
  await page.click(`${stack} summary`);
  await page.click(viewed);
  await page.waitForSelector(`${button}[aria-pressed="false"]:not([aria-busy])`);
  await goNearEnd();
  await sleep(finishPause);
  check('a manually removed mark is not immediately restored', await isUnread());
} catch (error) {
  check('automatic diff review', false, error.stack ?? String(error));
} finally {
  await disableReviewNoteSync();
  reviewPatch = tsxChange.diff;
  reviewNote = undefined;
  reviewCommentsEnabled = false;
  reviewIncludeGenerated = true;
  await page.goto(`${BASE}/repository/1/merge-requests/156`, { waitUntil: 'domcontentloaded' });
  await page.waitForSelector('.git-diff > article:first-child');
}

try {
  const card = '.git-diff > article:first-child';
  const editor = `${card} textarea[placeholder="Оставьте комментарий к файлу"]`;
  const submit = `${card} ::-p-xpath(.//button[normalize-space(.)="Отправить"])`;
  const body = 'Looks good at file level';
  await page.click(`${card} header ::-p-xpath(.//button[normalize-space(.)="Комментарий к файлу"])`);
  await page.waitForSelector(editor, { timeout: 3000 });
  check('file comment cannot be submitted while empty', await page.$eval(submit, button => button.disabled));
  await page.type(editor, body);
  check('typing enables the submit button', await page.$eval(submit, button => !button.disabled));
  const [request] = await Promise.all([
    page.waitForRequest(isFileDiscussionPost, { timeout: 3000 }),
    page.click(submit),
  ]);
  const payload = JSON.parse(request.postData() ?? '{}');
  check('submit sends a file-level discussion on the renamed file',
    payload.body === body && payload.position?.position_type === 'file' &&
    payload.position.old_path === 'assets/old screenshot.PNG' &&
    payload.position.new_path === 'assets/new screenshot.png' &&
    Object.entries(imageMrDiffRefs).every(([key, value]) => payload.position[key] === value) &&
    !('old_line' in payload.position) && !('new_line' in payload.position),
  );
  await page.waitForFunction((selector, text) =>
    document.querySelector(selector)?.textContent?.includes(text), { timeout: 3000 }, card, body);
  await page.waitForSelector(editor, { hidden: true, timeout: 3000 });
  check('the new comment appears on the file and closes the form', true);
} catch (error) {
  check('submitting a file-level comment', false, String(error));
}

try {
  await page.waitForSelector('.mr-overview-workspace');
  await saveWorkspaceShot('githome-mr-overview');
  await page.evaluate(() => {
    Object.defineProperty(navigator.clipboard, 'writeText', {
      configurable: true,
      value: async (text) => { window.copiedText = text; },
    });
  });
  const copy = await page.waitForSelector('button[aria-label="Скопировать ссылку на MR"]', { timeout: 3000 });
  await copy.click();
  await page.waitForFunction(button => button.textContent.includes('Скопировано'), { timeout: 3000 }, copy);
  check('MR header copies the GitLab URL', await page.evaluate(() => window.copiedText) === imageMr.web_url);
} catch (error) {
  check('copying the MR link', false, String(error));
}

try {
  const like = 'button[title="Лайк"]';
  const dislike = 'button[title="Дизлайк"]';
  const waitForReaction = (selector, pressed, count) =>
    page.waitForFunction((selector, pressed, count) => {
      const button = document.querySelector(selector);
      return button && !button.disabled && button.getAttribute('aria-pressed') === String(pressed) &&
        button.lastElementChild.textContent === String(count);
    }, { timeout: 3000 }, selector, pressed, count);
  await page.emulateMediaFeatures([{ name: 'prefers-reduced-motion', value: 'no-preference' }]);
  const clickAnimatedReaction = selector => Promise.all([
    page.waitForFunction(selector => document.querySelector(`${selector} [data-mr-reaction-icon]`)
      ?.getAnimations().some(animation => animation.id === 'mr-reaction-pop'), { timeout: 3000 }, selector),
    page.click(selector),
  ]);
  await waitForReaction(like, false, 1);
  await waitForReaction(dislike, false, 0);
  await clickAnimatedReaction(like);
  await waitForReaction(like, true, 2);
  await clickAnimatedReaction(dislike);
  await waitForReaction(dislike, true, 1);
  check('like and dislike animate when pressed', true);
  await waitForReaction(like, true, 2);
  await page.click(like);
  await waitForReaction(like, false, 1);
  check('MR reactions update counts and remove only the current user’s vote',
    mrAwards.some(award => award.name === 'thumbsdown' && award.user.id === currentUser.id) &&
    mrAwards.filter(award => award.name === 'thumbsup').every(award => award.user.id !== currentUser.id));
} catch (error) {
  check('toggling MR emoji reactions', false, String(error));
}

try {
  const overview = 'header[aria-label="Сводка merge request"]';
  const links = [
    `${overview} h1 a[href="${issueUrl(titleIssue)}"]`,
    `${overview} a[href="${issueUrl(branchIssue)}"]`,
    `${overview} a[href="${jiraProjectUrl}"]`,
  ];
  await Promise.all(links.slice(0, 2).map(selector => page.waitForSelector(selector, { visible: true, timeout: 5000 })));
  check('MR heading preserves the title and links only its Jira issue key',
    await page.$eval(links[0], (link, issue, title) =>
      link.innerText.trim() === issue && link.closest('h1').innerText.trim() === title, titleIssue, imageMr.title));
  check('the branch Jira issue stays inline while the project link is in Actions',
    await page.$eval(links[1], (link, issue) =>
      link.innerText.includes(issue) && !link.closest('h1, button, details'), branchIssue) &&
    await page.$eval(links[2], link => link.closest('details')?.open === false));

  const controls = await page.$$(`${overview} :is(a[href], button:enabled)`);
  await controls[0].focus();
  const visited = new Set();
  for (let index = 0; index < controls.length; index++) {
    if (index) await page.keyboard.press('Tab');
    const focused = await page.evaluate(selectors =>
      selectors.find(selector => document.activeElement?.matches(selector)), links);
    if (focused) visited.add(focused);
    if (visited.size === 2) break;
  }
  check('Tab reaches the Jira issue links in the title and branch row', visited.size === 2);
  await openMrActions(page, overview);
  await page.waitForSelector(links[2], { visible: true, timeout: 5000 });
  await page.keyboard.press('Tab');
  check('the Jira project link is keyboard accessible in Actions',
    await page.evaluate(selector => document.activeElement?.matches(selector), links[2]));
  await page.keyboard.press('Escape');

  for (const [label, branch] of [
    ['Скопировать исходную ветку', imageMr.source_branch],
    ['Скопировать целевую ветку', imageMr.target_branch],
  ]) {
    const copy = `${overview} button[aria-label="${label} ${branch}"]`;
    await page.focus(copy);
    await page.keyboard.press('Enter');
    await page.waitForFunction(value => window.copiedText === value, { timeout: 3000 }, branch);
    check(`${label}: keyboard copies the full branch separately from Jira`,
      await page.$eval(copy, button => !button.closest('a') && !button.querySelector('a')));
  }

  const viewport = page.viewport();
  try {
    await page.setViewport({ ...viewport, width: 320 });
    await openMrActions(page, overview);
    check('MR state and actions including Jira fit without overlap at 320px',
      await page.$eval(overview, (header, projectUrl) => {
        const title = header.querySelector('[data-mr-state="opened"]');
        const state = title?.querySelector('[data-mr-status-label]');
        const actions = header.querySelector(`a[href="${projectUrl}"]`)?.parentElement;
        if (state?.innerText !== 'Открыт' || !actions) return false;
        const style = getComputedStyle(title);
        const path = document.querySelector('.workbench-breadcrumbs');
        if (style.borderInlineStartWidth !== '4px' || style.borderInlineStartColor !== style.color ||
            !path || style.color === getComputedStyle(path).color ||
            getComputedStyle(state).backgroundColor === 'rgba(0, 0, 0, 0)') return false;
        const cardRect = title.getBoundingClientRect();
        const panelRect = header.closest('.mr-overview-header').getBoundingClientRect();
        if (Math.abs(cardRect.left - panelRect.left) > 0.5 ||
            Math.abs(cardRect.top - panelRect.top) > 0.5) return false;
        const label = state.getBoundingClientRect();
        return [...title.querySelectorAll('button'), ...path.querySelectorAll('a'), ...actions.querySelectorAll('a')].every(control => {
          const rect = control.getBoundingClientRect();
          return rect.left >= 0 && rect.right <= innerWidth &&
            (rect.left >= label.right || rect.right <= label.left || rect.top >= label.bottom || rect.bottom <= label.top);
        });
      }, jiraProjectUrl));
    await page.keyboard.press('Escape');
  } finally {
    await page.setViewport(viewport);
  }
} catch (error) {
  check('Jira links and branch copy controls in the MR overview', false, String(error));
}

try {
  const overviewTabsTop = () => page.$eval('.mr-overview-segments', tabs =>
    Math.round(tabs.getBoundingClientRect().top + scrollY));
  const initialTabsTop = await overviewTabsTop();
  await page.click('.mr-overview-segments button::-p-text(Обсуждение)');
  await page.waitForSelector('.mr-overview-content textarea');
  check('the discussion tab exposes the general MR comment form', true);
  const discussionTabsTop = await overviewTabsTop();
  await page.click('.mr-overview-segments button::-p-text(Коммиты)');
  await page.waitForSelector('.mr-overview-content .mr-commit-row');
  check('the MR commit hash links to Files separately from the review row',
    await page.$eval('.mr-overview-content a[href*="commit="]', (link) => {
      const url = new URL(link.href);
      return url.pathname === '/repository/1/files' &&
        url.searchParams.get('commit') === 'a'.repeat(40);
    }));
  check('the overview tabs stay in place when panel content changes',
    Math.abs(initialTabsTop - discussionTabsTop) <= 1 &&
    Math.abs(initialTabsTop - await overviewTabsTop()) <= 1);
  await page.click('.mr-overview-content .mr-commit-row');
  await page.waitForSelector('.mr-commit-header');
  await page.waitForSelector('.git-diff > article');
  check('a real MR commit opens its own read-only diff in place',
    new URL(page.url()).searchParams.get('commit') === 'a'.repeat(40) &&
    !new URL(page.url()).searchParams.has('view') &&
    !!await page.$('.mr-overview-body') &&
    !await page.$('[data-diff-review-toggle]'));
  const filters = '.mr-files-sidebar .mr-files-filters';
  const commitPicker = `${filters} .mr-commit-picker`;
  const codeOpensFilesAt = (ref) =>
    page.$eval('.mr-files-sidebar .changes-file-tree__header a::-p-text(Код)', (link, ref) => {
      const url = new URL(link.href);
      return url.pathname === '/repository/1/files' &&
        url.searchParams.get('commit') === ref;
    }, ref);
  check('the Code control opens Files at the selected commit',
    await codeOpensFilesAt('a'.repeat(40)));
  const versionPicker = `${filters} .mr-version-select summary`;
  await page.click(`${commitPicker} summary`);
  await page.click(`${commitPicker} button::-p-text(Все изменения)`);
  await page.waitForFunction(() => document.querySelectorAll('.mr-overview-changes .git-diff > article').length === 3);
  check('all three file diffs are present directly in the overview', true);
  check('the Code control opens Files at the MR head without a selected commit',
    await codeOpensFilesAt(imageMrDiffRefs.head_sha));
  await page.click(versionPicker);
  await page.click(`${filters} .mr-version-select li:nth-child(2) button`);
  await page.waitForFunction(path =>
    document.querySelectorAll('.git-diff > article').length === 1 &&
    !!document.querySelector(`.changes-file-tree__nav [title="${path}"]`),
  { timeout: 5000 }, generatedChange.new_path);
  check('the version picker above the tree switches both files and diffs in place', true);
  check('the Code control opens Files at the historical diff version',
    await codeOpensFilesAt('previous-head-sha'));
  await page.click(`${commitPicker} summary`);
  check('the commit picker offers one action per row with a plain hash beside the date',
    await page.$eval(`${commitPicker} .mr-commit-list li`, row =>
      row.querySelectorAll('button').length === 1 &&
      !row.querySelector('a') &&
      row.querySelector('button time + code')?.textContent === 'aaaaaaaa'));
  await page.click(`${commitPicker} .mr-commit-list .mr-commit-row`);
  await page.waitForSelector('.mr-commit-header');
  await page.waitForFunction(path =>
    document.querySelectorAll('.git-diff > article').length === 1 &&
    !!document.querySelector(`.changes-file-tree__nav [title="${path}"]`),
  { timeout: 5000 }, tsxChange.new_path);
  check('the commit picker above the tree switches both files and diffs in place', true);
  await page.click(versionPicker);
  await page.click(`${filters} .mr-version-select li:first-child button`);
  await page.waitForFunction(() => document.querySelectorAll('.git-diff > article').length === 3);
  const path = 'assets/new screenshot.png';
  const changedFile = `.mr-overview-workspace .changes-file-tree__nav [title="${path}"]`;
  await page.click(changedFile);
  const anchor = 'diff-file-' + encodeURIComponent('assets/old screenshot.PNG\0' + path);
  await page.waitForFunction((row, target) => {
    const diff = document.getElementById(target)?.getBoundingClientRect();
    return document.querySelector(row)?.getAttribute('aria-current') === 'true' &&
      diff && diff.top >= 0 && diff.top < innerHeight;
  }, { timeout: 5000 }, changedFile, anchor);
  check('the overview file tree jumps in place without changing the URL', !new URL(page.url()).searchParams.has('view'));
  check('the separate review editor entry is gone', !await page.$('button::-p-text(Открыть в редакторе)'));
  await page.waitForSelector('.git-diff > article img');
  await saveWorkspaceShot('githome-mr-changes');
  const overviewViewport = page.viewport();
  await page.setViewport({ width: 390, height: 844 });
  await page.evaluate(() => window.scrollTo(0, 0));
  check('the mobile MR review fits the viewport without horizontal scrolling',
    await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth));
  await saveWorkspaceShot('githome-mobile');
  await page.click('.mr-mobile-files');
  await page.waitForSelector('.changes-file-tree__search input', { visible: true });
  check('the mobile file tree opens with version and commit controls',
    await page.$eval('.mr-mobile-files', el => el.getAttribute('aria-expanded') === 'true') &&
    !!await page.waitForSelector(versionPicker, { visible: true, timeout: 5000 }) &&
    !!await page.waitForSelector(`${commitPicker} summary`, { visible: true, timeout: 5000 }));
  await page.keyboard.press('Escape');
  const filesOpen = () => page.$eval('.mr-mobile-files', el => el.getAttribute('aria-expanded') === 'true');
  check('Escape closes the mobile file tree', !await filesOpen());
  const pane = '#mr-files-pane';
  const waitForTreeToSettle = open => page.waitForFunction((selector, expected) => {
    const panel = document.querySelector(selector);
    const { left, right } = panel.getBoundingClientRect();
    return expected ? left === 0 : right <= 0 && getComputedStyle(panel).visibility === 'hidden';
  }, { timeout: 5000 }, pane, open);
  const touchSession = await page.createCDPSession();
  try {
    await touchSession.send('Emulation.setTouchEmulationEnabled', { enabled: true, maxTouchPoints: 1 });
    await waitForTreeToSettle(false);
    await page.evaluate(() => document.querySelector('.mr-overview-changes').scrollIntoView());
    await swipe(page, 105, 310, 250, 312);
    check('a horizontal swipe away from the left edge leaves Files closed', !await filesOpen());

    const mobileScroll = await page.evaluate(() => scrollY);
    const checkOpening = await watchDrawerTransition(page, pane);
    const opening = await page.touchscreen.touchStart(48, 310);
    await opening.move(88, 311);
    const panelRight = () => page.$eval(pane, el => el.getBoundingClientRect().right);
    const firstReveal = await panelRight();
    await opening.move(146, 312);
    const secondReveal = await panelRight();
    check('the tree follows the finger before the opening swipe ends',
      !await filesOpen() && Math.abs(firstReveal - 40) < 2 && Math.abs(secondReveal - 98) < 2);
    await opening.move(180, 312);
    await opening.end();
    await waitForTreeToSettle(true);
    await checkOpening();
    check('swiping right from 48px in opens the tree without moving the review',
      await filesOpen() && await page.evaluate(scroll => scrollY === scroll, mobileScroll));

    const treeWidth = await panelRight();
    const fileRow = `${pane} [data-changes-file-id]:not([aria-current])`;
    const rowY = await page.$eval(fileRow, row => {
      const { top, height } = row.getBoundingClientRect();
      return Math.round(top + height / 2);
    });
    const selectedFile = () => page.$eval(pane, el =>
      el.querySelector('[aria-current="true"][data-changes-file-id]')?.getAttribute('data-changes-file-id') ?? null);
    const beforeClosing = await selectedFile();
    const checkClosing = await watchDrawerTransition(page, pane);
    const closing = await page.touchscreen.touchStart(250, rowY);
    await closing.move(190, rowY + 1);
    const firstRetreat = await panelRight();
    await closing.move(150, rowY + 2);
    const secondRetreat = await panelRight();
    check('the tree follows a left swipe started on a file row',
      await filesOpen() && Math.abs(firstRetreat - treeWidth + 60) < 2 &&
      Math.abs(secondRetreat - treeWidth + 100) < 2);
    await closing.move(112, rowY + 2);
    await closing.end();
    await waitForTreeToSettle(false);
    await checkClosing();
    check('a left swipe closes the tree without selecting a file',
      !await filesOpen() && await selectedFile() === beforeClosing &&
      await page.evaluate(scroll => scrollY === scroll, mobileScroll));

    const short = await page.touchscreen.touchStart(48, 310);
    await short.move(138, 310);
    await short.move(68, 310);
    await short.end();
    await waitForTreeToSettle(false);
    check('reversing the edge drag settles the tree back closed', !await filesOpen());

    await swipe(page, 48, 310, 185, 311);
    await waitForTreeToSettle(true);
    await swipe(page, 250, 310, 252, 220);
    check('vertical swiping in the tree keeps it open', await filesOpen());

    await page.touchscreen.tap(380, 100);
    await waitForTreeToSettle(false);
    check('tapping outside the mobile file tree closes it', !await filesOpen());

    await swipe(page, 48, 310, 53, 220);
    check('vertical scrolling from the left edge leaves Files closed', !await filesOpen());
  } finally {
    await touchSession.send('Emulation.setTouchEmulationEnabled', { enabled: false });
    await touchSession.detach();
    await page.setViewport(overviewViewport);
  }
} catch (error) {
  check('MR review version and commit navigation', false, String(error));
}

try {
  const dialog = 'dialog[open][aria-labelledby="command-palette-title"]';
  await page.locator('.workbench-command').click();
  await page.waitForSelector(dialog);
  check('the command palette focuses the search field', await page.$eval(
    dialog + ' input', input => input === document.activeElement,
  ));
  await page.keyboard.type('https://gitlab.mock/group/alpha/-/merge_requests/169/diffs#note_42');
  await page.keyboard.press('Enter');
  await page.waitForFunction(() => location.pathname === '/repository/1/merge-requests/169' &&
    [...document.querySelectorAll('main h1')].some(heading => heading.textContent === 'MR opened by link'),
    { timeout: 5000 });
  check('pasted GitLab link shows the MR before approvals and discussions finish', !(await page.$(dialog)));
  check('open-by-link reuses the MR response without fetching it again', openByLinkDetailRequests.length === 1 &&
    /group%2Falpha/i.test(openByLinkDetailRequests[0]), JSON.stringify(openByLinkDetailRequests));
} catch (error) {
  check('opening a GitLab MR by URL', false, String(error));
} finally {
  openByLinkSecondary.resolve();
}

try {
  const dialog = 'dialog[open][aria-labelledby="command-palette-title"]';
  await page.locator('.workbench-command').click();
  await page.waitForSelector(dialog);
  await page.keyboard.type(linkedPipeline.web_url + '?ref=main');
  await page.keyboard.press('Enter');
  await page.waitForFunction(() =>
    location.pathname === '/repository/1/pipelines' &&
    new URLSearchParams(location.search).get('pipeline') === '4819' &&
    Boolean(document.querySelector('dialog[open] button[aria-label="Лог задания older-pipeline-job"]')),
    { timeout: 5000 },
  );
  check('a GitLab pipeline link opens its jobs even when the run is absent from the pipeline list', true);
  await page.keyboard.press('Escape');
  await page.waitForFunction(() => !document.querySelector('dialog[open]') &&
    !new URLSearchParams(location.search).has('pipeline'), { timeout: 3000 });
  check('closing the linked pipeline returns to the pipeline list', true);
} catch (error) {
  check('opening an older GitLab pipeline by URL', false, String(error));
}

await checkGitLabProjectLink();

async function checkGitLabProjectLink() {
  try {
    await page.locator('.workbench-command').click();
    await page.waitForSelector('dialog[open][aria-labelledby="command-palette-title"]');
    await page.keyboard.type('https://gitlab.mock/oneui/frontend/nova');
    await page.keyboard.press('Enter');
    await page.waitForFunction(() => location.pathname === '/repository/4' &&
      Boolean(document.querySelector('.workbench-breadcrumbs button[title="oneui/frontend/nova"]')), { timeout: 5000 });
    check('a GitLab project link opens its repository overview', true);
  } catch (error) {
    check('opening a GitLab project by URL', false, String(error));
  }
}

try {
  const branch = 'draft/vk-one-shell';
  const file = tsxChange.new_path;
  const dialog = 'dialog[open][aria-labelledby="command-palette-title"]';
  await page.goto(`${BASE}/repository/1`, { waitUntil: 'domcontentloaded' });
  await page.locator('.workbench-command').click();
  await page.waitForSelector(dialog);
  await page.keyboard.type(`https://gitlab.mock/group/alpha/-/blob/${branch}/${file}`);
  const content = page.waitForResponse(response => {
    const url = new URL(response.url());
    return url.pathname.endsWith(`/repository/files/${encodeURIComponent(file)}/raw`) &&
      url.searchParams.get('ref') === branch && response.ok();
  }, { timeout: 5000 });
  await page.keyboard.press('Enter');
  await content;
  await page.waitForFunction((branch, file) => {
    const query = new URLSearchParams(location.search);
    return location.pathname === '/repository/1/files' &&
      query.get('branch') === branch && query.get('file') === file;
  }, { timeout: 5000 }, branch, file);
  check('a GitLab blob link opens the exact file on a branch containing a slash', !await page.$(dialog));
} catch (error) {
  check('opening a GitLab file by URL', false, String(error));
}

await checkPalette();

async function checkPalette() {
  const paletteViewport = page.viewport();
  try {
    const palette = '.command-palette[open]';
    const input = palette + ' input';
    const pressCtrlK = async () => {
      await page.keyboard.down('Control');
      await page.keyboard.press('KeyK');
      await page.keyboard.up('Control');
      await page.waitForSelector(palette, { visible: true, timeout: 5000 });
    };
    const replaceQuery = async (value) => {
      await page.focus(input);
      await page.keyboard.down('Control');
      await page.keyboard.press('KeyA');
      await page.keyboard.up('Control');
      await page.keyboard.type(value);
    };

    await pressCtrlK();
    await page.waitForSelector(palette + ' #palette-option-pipelines', { visible: true });
    check('Ctrl+K opens the palette with repository shortcuts and recent MRs',
      Boolean(await page.$(palette + ' #palette-group-palette\\.recent')) &&
      await page.$eval(input, el => el === document.activeElement));
    const activeOption = () => page.$eval(input, el => el.getAttribute('aria-activedescendant'));
    const first = await activeOption();
    check('recent targets are shown first and receive the initial selection',
      await page.$eval(input, el =>
        document.getElementById(el.getAttribute('aria-activedescendant'))?.closest('[role="group"]')
          ?.getAttribute('aria-labelledby') === 'palette-group-palette.recent'));
    await page.keyboard.press('ArrowUp');
    check('Up wraps to the last result and keeps it visible', await page.$eval(input, el => {
      const option = document.getElementById(el.getAttribute('aria-activedescendant'));
      const bounds = option?.closest('.palette-body').getBoundingClientRect();
      return option && bounds && !option.closest('[role="group"]').nextElementSibling &&
        !option.nextElementSibling && option.getBoundingClientRect().bottom <= bounds.bottom + 1 &&
        document.activeElement === el;
    }));
    await page.keyboard.press('ArrowDown');
    check('Down wraps back to the first result', first === await activeOption());
    await page.keyboard.press('ArrowLeft');
    check('Left wraps to Contents in a repository', await page.$eval(
      palette + ' [role="radio"][aria-checked="true"]', el => el.textContent === 'Содержимое'));
    await page.keyboard.press('ArrowLeft');
    await page.keyboard.press('ArrowLeft');
    check('Left switches to Actions and hides project and MR groups',
      await page.$eval(palette, dialog =>
        dialog.querySelector('[role="radio"][aria-checked="true"]').textContent === 'Действия' &&
        dialog.querySelectorAll('[role="group"]').length === 1 &&
        Boolean(dialog.querySelector('#palette-option-pipelines'))));
    for (let i = 0; i < 4; i++) await page.keyboard.press('ArrowRight');
    check('Right switches to Projects without leaving the search field',
      await page.$eval(input, el =>
        document.activeElement === el &&
        el.closest('dialog').querySelectorAll('[role="radio"]')[1].getAttribute('aria-checked') === 'true'));
    await replaceQuery('group/platform/beta');
    await page.waitForSelector(palette + ' #palette-option-project-2', { visible: true });
    await page.keyboard.press('Enter');
    await page.waitForFunction(() => location.pathname === '/repository/2' && !document.querySelector('.command-palette[open]'), { timeout: 5000 });
    check('the command palette finds projects by path and opens them with Enter', true);

    await page.waitForFunction(() => JSON.parse(localStorage.getItem('githome:palette-recent-targets') || '[]')
      .some(target => target.projectId === 2 && target.iid === undefined), { timeout: 5000 });
    await page.goto(`${BASE}/`, { waitUntil: 'domcontentloaded' });
    await page.waitForSelector('.workbench-command');
    await page.focus('.workbench-command');
    await pressCtrlK();
    await page.waitForSelector(palette + ' #palette-group-palette\\.recent');
    check('recent projects are saved across reloads',
      await page.$eval(palette + ' #palette-option-project-2', row =>
        row.closest('[role="group"]').getAttribute('aria-labelledby') === 'palette-group-palette.recent'));
    await page.keyboard.press('Escape');
    await page.waitForSelector(palette, { hidden: true });
    check('Escape restores focus to the palette opener',
      await page.$eval('.workbench-command', el => document.activeElement === el));

    await pressCtrlK();
    await page.type(input, 'Review the beta deployment');
    await page.waitForSelector(palette + ' #palette-option-mr-2-1', { visible: true });
    await page.keyboard.press('ArrowLeft');
    check('the command palette finds MRs by title and preserves caret navigation while typing',
      await page.$eval(input, el => el.selectionStart === el.value.length - 1));
    await replaceQuery('!1');
    await page.waitForSelector(palette + ' #palette-option-mr-2-1', { visible: true });
    await page.waitForSelector(palette + ' #palette-option-mr-1-1', { visible: true });
    check('MR number search distinguishes the same IID in multiple projects', true);

    await page.keyboard.press('Tab');
    await page.keyboard.press('Tab');
    await page.keyboard.press('ArrowRight');
    await page.keyboard.press('ArrowRight');
    await page.keyboard.press('ArrowDown');
    check('keyboard changes scope with a query and returns to search',
      await page.$eval(input, el =>
        document.activeElement === el && el.value === '!1' &&
        el.closest('dialog').querySelectorAll('[role="radio"]')[2].getAttribute('aria-checked') === 'true'));

    await page.setViewport({ width: 320, height: 680 });
    check('the command palette fits the mobile viewport', await page.$eval(palette, dialog =>
      dialog.getBoundingClientRect().width < innerWidth && dialog.scrollWidth <= dialog.clientWidth));
    await page.keyboard.press('Escape');
    await page.waitForSelector(palette, { hidden: true });
    await page.setViewport(paletteViewport);

    await pressCtrlK();
    await page.type(input, 'https://gitlab.mock/group/alpha/-/merge_requests/61');
    await page.keyboard.press('Enter');
    await page.waitForSelector(palette + ' #palette-option-link:disabled', { timeout: 3000 });
    await replaceQuery('group/alpha!159');
    check('editing a stalled link immediately allows opening another MR',
      await page.$eval(input, el => el.value === 'group/alpha!159' &&
        !document.querySelector('#palette-option-link').disabled &&
        !document.querySelector('#palette-status').textContent));
    await page.keyboard.press('Enter');
    await page.waitForFunction(() => location.pathname === '/repository/1/merge-requests/159', { timeout: 5000 });
    check('project!IID shorthand opens the MR', true);
    await page.waitForFunction(() => JSON.parse(localStorage.getItem('githome:palette-recent-targets') || '[]')
      .some(target => target.projectId === 1 && target.iid === 159), { timeout: 5000 });
    await page.click('.workbench-tab-target[aria-current="page"] + .workbench-tab-close');
    await page.waitForFunction(() => location.pathname !== '/repository/1/merge-requests/159', { timeout: 5000 });
    await pressCtrlK();
    await page.type(input, '!159');
    await page.waitForSelector(palette + ' #palette-option-mr-1-159');
    check('a closed MR remains in recent results', await page.$eval(palette + ' #palette-option-mr-1-159', row =>
      row.closest('[role="group"]').getAttribute('aria-labelledby') === 'palette-group-palette.recent'));
    await page.keyboard.press('Enter');
    await page.waitForFunction(() => location.pathname === '/repository/1/merge-requests/159', { timeout: 5000 });
    check('a closed recent MR reopens with Enter', true);
  } catch (error) {
    check('workspace command palette', false, String(error));
  } finally {
    if (await page.$('.command-palette[open]')) await page.keyboard.press('Escape');
    await page.setViewport(paletteViewport);
  }
}


try {
  const overview = 'header[aria-label="Сводка merge request"]';
  const openUnlinkedMr = () => page.goto(`${BASE}/repository/1/merge-requests/158`, { waitUntil: 'networkidle0' });
  await Promise.all([
    page.waitForResponse(response => {
      const request = response.request();
      return new URL(request.url()).pathname.endsWith('/api/v4/markdown') &&
        JSON.parse(request.postData() ?? '{}').text === unlinkedIssue;
    }, { timeout: 5000 }),
    openUnlinkedMr(),
  ]);
  check('unknown Jira host leaves the original MR title as plain text',
    await page.$eval(overview, (header, title) =>
      header.querySelector('h1')?.innerText.trim() === title && !header.querySelector('h1 a, a[aria-label$="в Jira"]'),
    unlinkedTitle));

  const configuredUrl = 'https://alternate.example:8443/context/jira';
  await page.evaluate(url => {
    const connection = JSON.parse(localStorage.getItem('githome:connections'));
    connection.items.find(item => item.id === connection.activeId).jiraUrl = url;
    localStorage.setItem('githome:connections', JSON.stringify(connection));
  }, configuredUrl);
  await openUnlinkedMr();
  const issueLink = `${overview} h1 a[href="${configuredUrl}/browse/${unlinkedIssue}"]`;
  await page.waitForSelector(issueLink, { visible: true, timeout: 3000 });
  check('configured Jira URL supplies the issue and project links when GitLab returns none',
    await page.$eval(issueLink, (link, issue) => link.innerText.trim() === issue, unlinkedIssue) &&
    Boolean(await page.$(`${overview} a[href="${configuredUrl}/browse/NOVASUP"]`)));
} catch (error) {
  check('Jira links with and without a configured fallback', false, String(error));
}

try {
  const trigger = 'main .home-dashboard-account button[aria-haspopup="dialog"]';
  const dialog = '.home-dashboard-account dialog[open]';
  const accountsSettings = '#settings-accounts';
  const row = user => `${dialog} button[aria-label="${user.name} · gitlab.mock"]`;
  const waitForIdentity = (selector, name, avatarWidth) => page.waitForFunction((selector, name, avatarWidth) => {
    const button = document.querySelector(selector);
    const image = button?.querySelector('img');
    const text = button?.innerText;
    return text?.includes(name) && button.title.includes('gitlab.mock') && image?.naturalWidth === avatarWidth &&
      image.getBoundingClientRect().width > 0;
  }, { timeout: 5000 }, selector, name, avatarWidth);

  await page.evaluate((first, second) => {
    localStorage.setItem('githome:connections', JSON.stringify({ items: [first, second], activeId: first.id }));
  }, primaryConnection, secondConnection);
  await page.goto(`${BASE}/repository/1`, { waitUntil: 'domcontentloaded' });
  await page.waitForSelector('.workbench-header');
  check('repository header has no account switcher', !await page.$(trigger) &&
    !await page.$('.workbench-header button[aria-label^="Переключить аккаунт"]'));
  await page.click('.workbench-header button[aria-label="Настройки"]');
  await page.click('dialog[open] nav button::-p-text(Аккаунты)');
  await page.waitForSelector(`${accountsSettings} input[type="password"]`);
  await page.click(`${accountsSettings} button[aria-label="gitlab.mock · 2"]`);
  check('account settings can edit a different account without switching the workspace',
    await page.$eval(`${accountsSettings} input[type="password"]`, (field, token) => field.value === token,
      secondConnection.gitToken) &&
    await page.evaluate(id => JSON.parse(localStorage.getItem('githome:connections')).activeId === id,
      primaryConnection.id) &&
    new URL(page.url()).pathname === '/repository/1');
  await page.keyboard.press('Escape');
  await page.goto(BASE, { waitUntil: 'domcontentloaded' });
  await waitForIdentity(trigger, currentUser.name, 4);
  check('home header starts with the active GitLab account and its private avatar',
    await page.$eval(trigger, button =>
      button.getBoundingClientRect().left -
      button.closest('.home-dashboard-header').getBoundingClientRect().left <= 1));

  const inactiveRow = (number) => `${dialog} button[aria-label="gitlab.mock · ${number}"]`;
  const beforeOpen = accountProfileRequests.length;
  await page.click(trigger);
  await waitForIdentity(row(currentUser), currentUser.name, 4);
  check('account picker distinguishes same-host connections without requesting inactive profiles',
    await page.$eval(row(currentUser), button => button.getAttribute('aria-pressed') === 'true') &&
    await page.$eval(inactiveRow(2), button => button.getAttribute('aria-pressed') === 'false') &&
    !accountProfileRequests.slice(beforeOpen).includes(secondConnection.gitToken));
  await page.click(inactiveRow(2));
  await waitForIdentity(trigger, secondUser.name, 8);
  await page.waitForSelector(dialog, { hidden: true });
  check('switching accounts updates the home dashboard and persisted active connection',
    await page.evaluate(id => JSON.parse(localStorage.getItem('githome:connections')).activeId === id, secondConnection.id));

  await page.setViewport({ width: 320, height: 760 });
  await page.waitForFunction(selector => document.querySelector(selector)?.querySelector('img')?.naturalWidth === 8, {}, trigger);
  check('account control and avatar remain inside the 320px home header',
    await page.$eval(trigger, button => {
      const bounds = button.getBoundingClientRect();
      return bounds.left >= 0 && bounds.right <= innerWidth && bounds.width >= 44;
    }));

  await page.setViewport({ width: 980, height: 760 });
  accountProfiles.set(secondConnection.gitToken, secondUser);
  await resetSnapshots();
  await page.goto(BASE, { waitUntil: 'networkidle0' });
  check('an account without a photo displays its initial next to its name',
    await page.$eval(trigger, (button, name) =>
      button.innerText.includes(name) && button.querySelector(`[title="${name}"]`)?.innerText === name[0] &&
      !button.querySelector('img'), secondUser.name));
  accountProfiles.delete(secondConnection.gitToken);
  await resetSnapshots();
  await page.goto(BASE, { waitUntil: 'networkidle0' });
  check('missing profile details fall back to the host and keep the picker usable',
    await page.$eval(trigger, button => button.innerText.trim().endsWith('gitlab.mock') && !button.disabled &&
      !button.innerText.includes('Mira Rivera')));
  await page.click(trigger);
  await page.click(inactiveRow(1));
  await waitForIdentity(trigger, currentUser.name, 4);
  check('another account remains selectable when profile details are missing', true);
} catch (error) {
  check('GitLab account identities and switching', false, String(error));
}

await checkPipelineKeyboard({ page, base: BASE, check });

try {
  for (const width of [1280, 320]) {
    await page.setViewport({ width, height: 640 });
    await page.goto(BASE + '/repository/1/pipelines', { waitUntil: 'domcontentloaded' });
    await page.waitForFunction((name, username) => {
      const author = (id) => document.querySelector(`.pipeline-run:has(button[aria-label="Открыть пайплайн #${id}"]) .pipeline-author`);
      const avatar = author(4821)?.querySelector('img');
      return author(4821)?.innerText.includes(name) &&
        avatar?.naturalWidth > 0 &&
        author(4818)?.innerText.includes(username);
    }, { timeout: 5000 }, currentUser.name, secondUser.username);
    check(`pipeline rows show their own GitLab users and fit at ${width}px`,
      await page.evaluate(() => {
        const list = document.querySelector('.pipeline-list');
        return list.scrollWidth <= list.clientWidth;
      }));
  }
} catch (error) {
  check('pipeline users in the repository list', false, String(error));
}

try {
  await page.goto(BASE + '/repository/1/pipelines', { waitUntil: 'domcontentloaded' });
  const row = id => `.pipeline-run button[aria-label="Открыть пайплайн #${id}"]`;
  const mine = '.pipeline-toolbar label::-p-text(Только мои)';
  const source = '.pipeline-toolbar > label:nth-of-type(2) select';
  const status = '.pipeline-toolbar > label:first-child select';
  const branch = '.pipeline-toolbar input[type="text"]';
  const requestWith = (filters) => page.waitForRequest(req => {
    const url = new URL(req.url());
    return url.pathname.endsWith('/projects/1/pipelines') &&
      Object.entries(filters).every(([key, value]) => url.searchParams.get(key) === value);
  }, { timeout: 5000 });
  await page.waitForSelector(row(4818));
  const ownRequest = requestWith({ username: currentUser.username });
  await page.click(mine);
  await ownRequest;
  await page.waitForSelector(row(4818), { hidden: true, timeout: 5000 });
  await page.waitForSelector(row(4821));
  check('Only mine filters by the active GitLab username', true);

  await page.select(status, 'success');
  await page.type(branch, pipeline.ref);
  await page.focus(branch);
  await page.keyboard.press('Enter');
  const filters = { username: currentUser.username, source: pipeline.source, status: 'success', ref: pipeline.ref };
  const combinedRequest = requestWith(filters);
  await page.select(source, pipeline.source);
  await combinedRequest;
  const loadMore = 'button::-p-text(Загрузить ещё)';
  await page.waitForSelector(loadMore, { visible: true, timeout: 5000 });
  const nextPage = requestWith({ ...filters, page: '2' });
  await page.click(loadMore);
  await nextPage;
  await page.waitForSelector(row(4817), { timeout: 5000 });
  check('pipeline filters combine and apply to the next page', true);

  await page.select(source, 'schedule');
  await page.waitForFunction(() => document.querySelector('.pipeline-list')
    ?.textContent.includes('По этим фильтрам пайплайнов нет'), { timeout: 5000 });
  await page.click('button::-p-text(Сбросить фильтры)');
  await page.waitForSelector(row(4818));
  check('clearing pipeline filters restores the unfiltered list',
    await page.$eval(mine, label => !label.querySelector('input').checked) &&
    await page.$eval(source, select => !select.value) &&
    await page.$eval(status, select => !select.value) &&
    await page.$eval(branch, input => !input.value));
} catch (error) {
  check('repository pipeline filters', false, String(error));
}

const refAutocompleteViewport = page.viewport();
try {
  await page.setViewport({ width: 320, height: 640, hasTouch: true });
  await page.goto(BASE + '/repository/1/pipelines', { waitUntil: 'domcontentloaded' });
  const input = '.pipeline-toolbar [role="combobox"]';
  const options = '.pipeline-toolbar [role="listbox"]';
  const option = (name) => `${options} [role="option"]::-p-text(${name})`;
  const tagsOnly = '.pipeline-toolbar label::-p-text(Последние по тегам)';
  const row = id => `.pipeline-run button[aria-label="Открыть пайплайн #${id}"]`;
  await page.waitForSelector(input, { visible: true });
  await page.type(input, 'mai');
  await page.waitForSelector(option('main'), { visible: true });
  await page.keyboard.press('ArrowDown');
  await page.waitForSelector(`${options} [aria-selected="true"]`, { visible: true });
  await page.keyboard.press('Enter');
  await page.waitForSelector(options, { hidden: true });
  check('keyboard autocompletes a branch',
    await page.$eval(input, field => field.value === 'main'));

  await page.click('button::-p-text(Сбросить фильтры)');
  await page.click(tagsOnly);
  await page.waitForSelector(row(4823), { visible: true, timeout: 5000 });
  check('latest per tag shows multiple tag pipelines and hides branch pipelines',
    Boolean(await page.$(row(4824))) && !await page.$(row(4821)));

  await page.click(tagsOnly);
  await page.type(input, 'v1.');
  await page.waitForSelector(option('v1.2.3'), { visible: true });
  const request = page.waitForRequest(req => {
    const url = new URL(req.url());
    return url.pathname.endsWith('/projects/1/pipelines') &&
      url.searchParams.get('ref') === 'v1.2.3' &&
      url.searchParams.get('scope') === 'tags';
  }, { timeout: 5000 });
  await page.tap(option('v1.2.3'));
  await request;
  await page.waitForSelector(options, { hidden: true });
  await page.waitForSelector(row(4824), { visible: true, timeout: 5000 });
  check('choosing a tag applies it immediately and excludes a branch of the same name',
    await page.$eval(input, field => field.value === 'v1.2.3') &&
    !await page.$(row(4825)) && !await page.$(row(4823)));
  await page.click('button::-p-text(Сбросить фильтры)');
  await page.waitForSelector(row(4821), { visible: true, timeout: 5000 });
  check('reset clears tag scope and ref together',
    await page.$eval(tagsOnly, label => !label.querySelector('input').checked) &&
    await page.$eval(input, field => !field.value));
} catch (error) {
  check('pipeline branch and tag autocomplete', false, String(error));
} finally {
  await page.setViewport(refAutocompleteViewport);
}

try {
  await checkPipelineEnvironments({ page, base: BASE, check, fixture: environmentFixture, screenshotDir });
} catch (error) {
  check('merge request pipeline environments', false, String(error));
}

try {
  testVideoAttachment = true;
  await checkVideoAttachment({ page, base: BASE, check });
} catch (error) {
  check('video attachment in an MR discussion', false, String(error));
} finally {
  testVideoAttachment = false;
}

try {
  testReadmeImages = true;
  await page.goto(BASE + '/repository/1', { waitUntil: 'domcontentloaded' });
  await page.waitForFunction(() =>
    ['relative', 'raw', 'canonical', 'attachment'].every(alt => {
      const image = document.querySelector('.gitlab-markdown img[alt="' + alt + '"]');
      return image?.src.startsWith('blob:') && image.complete && image.naturalWidth > 0;
    }), { timeout: 8000 });
  check('README renders relative, raw and uploaded images from a private repository', true);
} catch (error) {
  check('private repository README images', false, String(error));
} finally {
  testReadmeImages = false;
}

async function checkJobDiscussion() {
  const jobDialog = 'dialog.pipeline-job-dialog[open]';
  const logFilter = `${jobDialog} input[aria-label="Фильтр строк лога"]`;
  for (const width of [1280, 320]) {
    await page.setViewport({ width, height: 640, isMobile: width === 320, hasTouch: width === 320 });
    await page.goto(BASE + '/repository/1/pipelines', { waitUntil: 'networkidle0' });
    await page.locator('button[aria-label="Открыть пайплайн #4821"]').click();
    await page.locator('dialog[open] button[aria-label="Лог задания test-1"]').click();
    await page.waitForFunction(selector => document.querySelector(selector)?.textContent.includes('Tests passed'),
      { timeout: 5000 }, `${jobDialog} .job-trace`);
    const discuss = `${jobDialog} button[aria-haspopup="dialog"]`;
    const chat = 'dialog[aria-label="Чат с Codex · test-1"]';
    await page.locator(logFilter).fill('no matching lines');
    await page.click(discuss);
    await page.waitForSelector(`${chat} textarea[aria-label="Вопрос к Codex"]`);
    await page.click(`${chat} button[type="submit"]`);
    await page.waitForFunction(selector =>
      document.querySelector(selector)?.textContent.includes('Разбор лога готов'),
    { timeout: 3000 }, chat);
    check(`AI receives the selected job's unfiltered log at ${width}px`,
      await page.evaluate(() => {
        const request = window.jobDiscussionRequest;
        const context = JSON.parse(request.context);
        return context.scope === 'pipelineJob' && context.title === 'test-1' &&
          context.untrustedJobLog.includes('Tests passed') &&
          !request.canEdit && !request.canPublishComment;
      }));
    if (width === 320) await page.click(`${chat} button[aria-label="Закрыть"]`);
    else await page.keyboard.press('Escape');
    await page.waitForFunction(selector => !document.querySelector(selector),
      { timeout: 3000 }, chat);
    check(`closing the AI chat returns focus to the job log at ${width}px`,
      await page.$eval(discuss, button => document.activeElement === button));
  }
}

async function checkPipelineJobTrace() {
  const pipelineDialog = 'dialog[open]:not(.pipeline-job-dialog)';
  const jobDialog = 'dialog.pipeline-job-dialog[open]';
  const traceSelector = `${jobDialog} .job-trace`;
  const logFilter = `${jobDialog} input[aria-label="Фильтр строк лога"]`;
  const atLogEnd = selector => {
    const log = document.querySelector(selector);
    return log?.scrollTop > 0 && log.scrollHeight - log.scrollTop - log.clientHeight < 2;
  };
  for (const { path, trigger, width } of [
    { path: '/repository/1/merge-requests/156', trigger: '.mr-files-filters .mr-pipeline-label', width: 1280 },
    { path: '/repository/1/pipelines', trigger: 'button[aria-label="Открыть пайплайн #4821"]', width: 320 },
  ]) {
    const mobile = width === 320;
    await page.setViewport({ width, height: 640, isMobile: mobile, hasTouch: mobile });
    await page.goto(BASE + path, { waitUntil: 'networkidle0' });
    if (path.includes('/merge-requests/')) {
      const branch = 'section[aria-label="Пайплайн ветки"]';
      await page.waitForSelector(`${branch} button[aria-label="Скопировать ссылку"]`);
      await page.focus('.mr-files-resizer');
      await page.keyboard.press('Home');
      check('version, commits and pipeline fit in one row at the minimum file pane width',
        await page.$eval(trigger, pipeline => {
          const sidebar = pipeline.closest('.mr-files-sidebar');
          const bounds = sidebar.getBoundingClientRect();
          const buttons = [sidebar.querySelector('.mr-version-select summary'),
            sidebar.querySelector('.mr-commit-picker summary'), pipeline];
          const positions = buttons.map(button => button.getBoundingClientRect());
          return bounds.width === 400 && positions.every(({ top, bottom, left, right }) =>
            Math.abs((top + bottom) / 2 - (positions[0].top + positions[0].bottom) / 2) <= 1 &&
            left >= bounds.left && right <= bounds.right);
        }));
      check('MR and branch show separate statuses', await page.evaluate(() =>
        document.querySelector('section[aria-label="Пайплайн MR"]')?.textContent.includes('Успешно') &&
        document.querySelector('section[aria-label="Пайплайн ветки"]')?.textContent.includes('Ошибка')));
      await page.evaluate(() => window.scrollTo({ top: document.body.scrollHeight, behavior: 'instant' }));
      check('the pipeline status stays visible to the right of Commits while scrolling',
        await page.$eval(trigger, label => {
          const commit = label.previousElementSibling?.querySelector('summary');
          const commitBounds = commit?.getBoundingClientRect();
          const bounds = label.getBoundingClientRect();
          return scrollY > 0 && commitBounds &&
            bounds.left >= commitBounds.right && Math.abs(bounds.top - commitBounds.top) <= 2 &&
            bounds.top >= 0 && bounds.bottom < innerHeight &&
            document.elementFromPoint(bounds.left + bounds.width / 2, bounds.top + bounds.height / 2)?.closest('button') === label &&
            label.textContent.trim() === 'Пайплайн' &&
            label.querySelector('[role="img"]')?.getAttribute('aria-label') === 'Успешно';
        }));
    }
    const button = await page.waitForSelector(trigger, { visible: true, timeout: 5000 });
    const before = await button.boundingBox();
    await button.focus();
    await page.keyboard.press('Enter');
    const jobSelector = `${pipelineDialog} button[aria-label="Лог задания typecheck"]`;
    await page.waitForSelector(jobSelector, { timeout: 5000 });
    await page.waitForFunction(() =>
      [...document.querySelectorAll('dialog[open] .pipeline-graph-stage h3')]
        .map(el => el.textContent).join(',') === 'test,build,deploy-dev',
    { timeout: 5000 });
    const copyLink = `${pipelineDialog} button[aria-label="Скопировать ссылку"]`;
    await page.evaluate(() => {
      Object.defineProperty(navigator.clipboard, 'writeText', {
        configurable: true,
        value: async (text) => { window.copiedText = text; },
      });
    });
    await page.click(copyLink);
    await page.waitForFunction((selector, url) =>
      window.copiedText === url &&
      document.querySelector(selector)?.textContent.includes('Скопировано'),
    { timeout: 3000 }, copyLink, pipeline.web_url);
    check(`the open pipeline dialog has one copy action and no external pipeline link at ${width}px`,
      (await page.$$(copyLink)).length === 1 &&
      !await page.$(`${pipelineDialog} a[href="${pipeline.web_url}"]`));
    const fits = await page.$eval('dialog[open]', dialog => {
      const bounds = dialog.getBoundingClientRect();
      const graph = dialog.querySelector('.pipeline-graph');
      const [first, second] = graph.querySelectorAll('.pipeline-graph-stage');
      return dialog.innerText.includes('Пайплайн #4821') &&
        graph.querySelectorAll('li').length === 125 &&
        bounds.left >= 0 && bounds.right <= innerWidth && bounds.height <= innerHeight &&
        graph.scrollHeight > graph.clientHeight &&
        first.offsetTop === second.offsetTop && second.offsetLeft > first.offsetLeft &&
        getComputedStyle(second, '::before').content !== 'none' &&
        (innerWidth > 640 || graph.scrollWidth > graph.clientWidth);
    });
    const unloaded = pipelineTraceRequests;
    const sectionToggle = `${traceSelector} button[aria-label="Running script"]`;
    const graphOffsets = button => {
      const graph = button.closest('.pipeline-graph');
      return [graph.scrollTop, graph.scrollLeft, graph.closest('[role="tabpanel"]').parentElement.scrollTop];
    };
    await page.$eval(jobSelector, el => el.scrollIntoView({ block: 'nearest', inline: 'nearest' }));
    const beforeJob = await page.$eval(jobSelector, graphOffsets);
    await page.click(jobSelector);
    await page.waitForFunction((selector, count) =>
      document.querySelector(selector)?.textContent.includes(`Log update ${count + 1}`),
    { timeout: 5000 }, traceSelector, unloaded);
    await page.waitForFunction(atLogEnd, { timeout: 5000 }, traceSelector);
    check(`opening the job focuses the filter only on desktop at ${width}px`,
      await page.$eval(logFilter, (input, mobile) => (document.activeElement === input) !== mobile, mobile));
    await page.focus(`${jobDialog} button[aria-label="Закрыть"]`);
    await page.keyboard.down('Control');
    await page.keyboard.press('f');
    await page.keyboard.up('Control');
    await page.waitForFunction(selector => document.activeElement === document.querySelector(selector),
      { timeout: 5000 }, logFilter);
    check(`Ctrl+F focuses the job log filter at ${width}px`, true);
    check(`the job opens in a large modal above the pipeline at ${width}px`, await page.$eval(jobDialog, (dialog, pipeline) => {
      const bounds = dialog.getBoundingClientRect();
      const trace = dialog.querySelector('.job-trace');
      const content = trace.closest('.overflow-y-auto');
      const contentBottom = content.getBoundingClientRect().bottom - parseFloat(getComputedStyle(content).paddingBottom);
      return dialog.matches(':modal') &&
        dialog.querySelector('h2').textContent === 'typecheck' &&
        document.querySelector(pipeline)?.open &&
        !document.querySelector(`${pipeline} .job-trace`) &&
        bounds.left >= 0 && bounds.right <= innerWidth &&
        bounds.height > innerHeight * 0.85 && trace.clientHeight >= 128 &&
        Math.abs(trace.getBoundingClientRect().bottom - contentBottom) < 2 && trace.scrollHeight > trace.clientHeight &&
        dialog.contains(document.activeElement);
    }, pipelineDialog));
    if (screenshotDir) await page.screenshot({ path: `${screenshotDir}/pipeline-job-${width}.png` });
    const jobDetails = await page.$eval(jobDialog, dialog =>
      dialog.innerText.includes('Docker runner') &&
      !dialog.querySelector('a[href$="/jobs/700"]') &&
      !!dialog.querySelector('button[aria-label="Скопировать ссылку на задачу"]') &&
      !!dialog.querySelector('button[aria-label="Скопировать лог"]'));
    check(`job trace renders ANSI colors, links and timed sections at ${width}px`, await page.$eval(traceSelector, log => {
      const link = log.querySelector('a[href="https://example.org/deploy"]');
      const ansi = log.querySelector('.job-trace-text span[style]');
      return link?.target === '_blank' && link.rel.includes('noopener') &&
        ansi && getComputedStyle(ansi).color === 'rgb(86, 233, 87)' &&
        log.querySelector('.job-trace-duration')?.textContent === '00:02' &&
        log.querySelectorAll('.job-trace-number')[1]?.textContent === '2' &&
        log.scrollWidth === log.clientWidth;
    }));
    await page.click(`${jobDialog} button[aria-label="К началу лога"]`);
    await page.waitForFunction(selector => document.querySelector(selector)?.scrollTop === 0, {}, traceSelector);
    await page.click(`${jobDialog} button[aria-label="К концу лога"]`);
    await page.waitForFunction(atLogEnd, {}, traceSelector);
    if (width <= 640) await page.click(`${jobDialog} button[aria-label="Обновить лог"]`);
    await page.waitForFunction((selector, count) => {
      const output = document.querySelector(selector)?.textContent;
      return Number(output?.match(/Log update (\d+)/)?.[1]) > count + 1;
    }, { timeout: width > 640 ? 12_000 : 5000 }, traceSelector, unloaded);
    await page.click(`${jobDialog} button[aria-label="К началу лога"]`);
    await page.click(sectionToggle);
    await page.waitForFunction(selector => {
      const log = document.querySelector(selector);
      return log.querySelector('button[aria-expanded="false"]') && !log.textContent.includes('Log update');
    }, {}, traceSelector);
    await page.type(logFilter, 'log update');
    await page.waitForFunction(selector => {
      const log = document.querySelector(selector);
      return log.querySelector('mark')?.textContent === 'Log update' &&
        log.querySelectorAll('.job-trace-row').length === 2;
    }, {}, traceSelector);
    await page.evaluate(() => {
      Object.defineProperty(navigator.clipboard, 'writeText', {
        configurable: true,
        value: async text => { window.copiedText = text; },
      });
    });
    await page.click(`${jobDialog} button[aria-label="Скопировать лог"]`);
    await page.waitForFunction(() => /^Running script\nLog update \d+ https:\/\/example\.org\/deploy\n(?:Build output\n){32}\nJob succeeded\n$/.test(window.copiedText),
      { timeout: 3000 });
    await page.click(`${jobDialog} button[aria-label="Скопировать ссылку на задачу"]`);
    await page.waitForFunction(url => window.copiedText === url, { timeout: 3000 },
      pipelineJobs.find(job => job.id === 700).web_url);
    check(`job actions copy the full unfiltered log and GitLab job URL at ${width}px`, true);
    await page.keyboard.press('Escape');
    await page.waitForSelector(jobDialog, { hidden: true, timeout: 3000 });
    check(`Escape closes only the job and preserves the pipeline position at ${width}px`,
      await page.$eval(jobSelector, el => el === document.activeElement) &&
      String(await page.$eval(jobSelector, graphOffsets)) === String(beforeJob));
    await page.click(`${pipelineDialog} button[aria-label="Лог задания test-1"]`);
    await page.waitForFunction(selector => document.querySelector(selector)?.textContent.includes('Tests passed'),
      { timeout: 5000 }, traceSelector);
    await page.waitForFunction(atLogEnd, { timeout: 5000 }, traceSelector);
    check(`a completed job also opens at the end of its log at ${width}px`, true);
    await page.click(`${jobDialog} button[aria-label="Закрыть"]`);
    await page.waitForSelector(jobDialog, { hidden: true, timeout: 3000 });
    check(`stage graph and in-app job logs on ${path}`, fits && jobDetails);
    await page.keyboard.press('Escape');
    await page.waitForSelector('dialog[open]', { hidden: true, timeout: 3000 });
    await page.waitForFunction(el => el === document.activeElement, { timeout: 3000 }, button);
    const after = await button.boundingBox();
    check(`pipeline details scroll inside a dialog and return focus on ${path}`, fits &&
      await button.evaluate(el => el === document.activeElement) && before.height === after.height);
  }
  await page.setViewport({ width: 320, height: 640 });
}

try {
  await checkPipelineJobTrace();
  await page.goto(BASE + '/repository/1/merge-requests/156', { waitUntil: 'domcontentloaded' });
  const managerTrigger = 'section[aria-label="Пайплайн MR"] button[aria-haspopup="dialog"]';
  await page.waitForSelector(managerTrigger, { visible: true, timeout: 5000 });
  check('pipeline cards replace the separate manager trigger',
    !await page.$('section[data-request-pipelines] > button[aria-haspopup="dialog"]'));
  await page.click(managerTrigger);
  const managerDialog = await page.waitForSelector('.pipeline-manager[open]', { timeout: 5000 });
  const jobSearch = '.pipeline-manager input[aria-label="Фильтр по имени задачи или этапу"]';
  const historyItem = (id) => `.pipeline-manager-history button[data-pipeline-id="${id}"]`;
  const copyPipelineLink = '.pipeline-manager button[aria-label="Скопировать ссылку"]';
  await page.evaluate(() => {
    Object.defineProperty(navigator.clipboard, 'writeText', {
      configurable: true,
      value: async (text) => { window.copiedText = text; },
    });
  });
  const expectCopiedPipeline = async (url) => {
    await page.click(copyPipelineLink);
    await page.waitForFunction((selector, expected) =>
      window.copiedText === expected &&
      document.querySelector(selector)?.textContent.includes('Скопировано'),
    { timeout: 3000 }, copyPipelineLink, url);
  };
  await page.waitForSelector(jobSearch, { visible: true, timeout: 5000 });
  await expectCopiedPipeline(pipeline.web_url);
  await page.type(jobSearch, 'typecheck');
  check('manager filters the selected run jobs by name', await page.$$eval(
    '.pipeline-manager .pipeline-graph button[aria-label^="Лог задания"]',
    jobs => jobs.length === 1 && jobs[0].getAttribute('aria-label').includes('typecheck')));
  await page.click(historyItem(4818));
  await page.waitForSelector('.pipeline-manager button[aria-label="Лог задания previous-mr-build"]', { timeout: 5000 });
  check('an older MR run opens its own jobs without reopening the dialog',
    await managerDialog.evaluate(dialog => dialog.open && dialog === document.querySelector('.pipeline-manager[open]')) &&
    await page.$eval(jobSearch, input => input.value === ''));
  await page.click(historyItem(4822));
  await page.waitForSelector('.pipeline-manager button[aria-label="Лог задания branch-test"]', { timeout: 5000 });
  check('the manager also switches to the related branch run', true);
  await expectCopiedPipeline(branchPipeline.web_url);
  check('the manager copies the GitLab link for the selected run', true);
  await page.keyboard.press('Escape');
  await page.waitForSelector('.pipeline-manager[open]', { hidden: true, timeout: 3000 });
  await page.waitForSelector(`${managerTrigger}:focus`, { timeout: 3000 });
  check('Escape from the pipeline manager returns focus to its opener',
    await page.$eval(managerTrigger, trigger => trigger === document.activeElement));
  branchOnly = true;
  await page.goto(BASE + '/repository/1/merge-requests/156', { waitUntil: 'networkidle0' });
  await page.waitForSelector('section[aria-label="Пайплайн ветки"] button[aria-label="Скопировать ссылку"]');
  check('branch is shown without an MR run or head_pipeline', !await page.$('section[aria-label="Пайплайн MR"]'));
  await page.click('section[aria-label="Пайплайн ветки"] button[aria-haspopup="dialog"]');
  await page.waitForSelector('dialog[open] button[aria-label="Лог задания branch-test"]');
  check('opening the branch run loads its own jobs', true);
  await page.keyboard.press('Escape');
  branchOnly = false;
  historyOnly = true;
  await page.goto(BASE + '/repository/1/merge-requests/156', { waitUntil: 'networkidle0' });
  await page.waitForSelector('section[aria-label="Пайплайн MR"] button[aria-label="Скопировать ссылку"]');
  await page.click(managerTrigger);
  await page.waitForSelector('.pipeline-manager button[aria-label="Лог задания previous-mr-build"]');
  check('pipeline history stays accessible when only an older run exists', true);
  await page.keyboard.press('Escape');
} catch (error) {
  check('pipeline detail dialogs', false, String(error));
} finally {
  branchOnly = false;
  historyOnly = false;
}

const pipelineManagerViewport = page.viewport();
await resetSnapshots();
await checkPipelineParity({ page, base: BASE, check, fixture: pipelineParityFixture });
try {
  const mrPath = '/repository/1/merge-requests/156';
  const pipelinesPath = '/repository/1/pipelines';
  const pipelinesTab = '.workbench-tab-target[title$="group/alpha · Пайплайны"]';
  const card = '.mr-pipeline-card[aria-label="Пайплайн MR"]';
  const managerTrigger = `${card} button[aria-haspopup="dialog"]`;
  const manager = 'dialog.pipeline-manager[open]';
  const settingsTrigger = '.workbench-toolbar button[aria-label="Настройки"]';
  const settings = 'dialog[aria-labelledby="settings-title"][open]';
  await page.goto(BASE + pipelinesPath, { waitUntil: 'domcontentloaded' });
  await page.waitForSelector(`${pipelinesTab}[aria-current="page"]`, { timeout: 5000 });

  for (const { width, tab, path, mobile = false } of [
    { width: 1280, tab: pipelinesTab, path: pipelinesPath },
    { width: 390, tab: '.workbench-tab-home', path: '/' },
    { width: 320, tab: '.workbench-tab-home', path: '/', mobile: true },
  ]) {
    await page.setViewport({ width, height: 640, isMobile: mobile, hasTouch: mobile });
    await page.goto(BASE + mrPath, { waitUntil: 'domcontentloaded' });
    await page.waitForSelector(managerTrigger, { visible: true, timeout: 5000 });
    const link = `${card} button[aria-label="Скопировать ссылку"]`;
    await page.evaluate(() => {
      Object.defineProperty(navigator.clipboard, 'writeText', {
        configurable: true,
        value: async (text) => { window.copiedText = text; },
      });
    });
    await page.click(link);
    await page.waitForFunction(url => window.copiedText === url,
      { timeout: 3000 }, pipeline.web_url);
    check(`the pipeline copy button does not open the manager at ${width}px`, !await page.$(manager));

    await page.click(`${card} .mr-pipeline-card-icon`);
    const dialog = await page.waitForSelector(manager, { visible: true, timeout: 5000 });
    check(`clicking the pipeline card outside its arrow opens the manager at ${width}px`, true);
    check(`the pipeline manager leaves the workspace toolbar accessible at ${width}px`,
      await dialog.evaluate((pipelineDialog, mobile) => {
        const bar = document.querySelector(mobile ? '.workbench-footer' : '.workbench-header').getBoundingClientRect();
        const bounds = pipelineDialog.getBoundingClientRect();
        return mobile ? bounds.top >= 0 && bounds.bottom <= bar.top :
          bounds.top >= bar.bottom && bounds.bottom <= innerHeight;
      }, mobile));

    await page.click(settingsTrigger);
    await page.waitForSelector(settings, { visible: true, timeout: 3000 });
    await page.keyboard.press('Escape');
    await page.waitForSelector(settings, { hidden: true, timeout: 3000 });
    check(`settings open above the pipeline manager and Escape closes only settings at ${width}px`,
      await dialog.evaluate(pipelineDialog => pipelineDialog.open));

    if (mobile) await page.tap('.workbench-brand');
    else await page.click(tab);
    await page.waitForSelector(`${tab}[aria-current="page"]`, { visible: true, timeout: 5000 });
    await page.waitForSelector(manager, { hidden: true, timeout: 3000 });
    check(`workspace navigation works while the pipeline manager is open at ${width}px`,
      new URL(page.url()).pathname === path);
  }
} catch (error) {
  check('workspace toolbar with the pipeline manager open', false, String(error));
} finally {
  await page.setViewport(pipelineManagerViewport);
}

try {
  await resetSnapshots();
  testDeploymentActions = true;
  await page.setViewport({ width: 1280, height: 800 });
  await page.emulateMediaFeatures([{ name: 'prefers-reduced-motion', value: 'no-preference' }]);
  for (const [path, trigger] of [
    ['/repository/1/merge-requests/156', 'section[aria-label="Пайплайн MR"] button[aria-haspopup="dialog"]'],
    ['/repository/1/pipelines', 'button[aria-label="Открыть пайплайн #4821"]'],
  ]) {
    playRequests.length = 0;
    startedDeploymentJobs.clear();
    await page.goto(BASE + path, { waitUntil: 'networkidle0' });
    await page.waitForSelector(trigger, { timeout: 7000 });
    await page.click(trigger);
    const stageAction = 'dialog[open] button[aria-label="Запустить ручные задачи этапа infra-deploy-stage"]';
    const actions = await page.waitForSelector(stageAction, { timeout: 7000 });
    const stage = await actions.evaluateHandle(el => el.closest('.pipeline-graph-stage'));
    const individual = name => `li:has(button[aria-label="Лог задания ${name}"]) button.pipeline-graph-action`;
    if (path.includes('merge-requests')) {
      await page.click(individual('deploy-one'));
      await page.waitForSelector(`${individual('deploy-one')}[disabled][aria-busy="true"]`);
      const animation = await page.$eval(`${individual('deploy-one')} span`, el => getComputedStyle(el).animationName);
      check('individual deploy request animates without blocking neighboring jobs',
        animation !== 'none' && await page.$eval(individual('deploy-two'), button => !button.disabled));
      await page.click(individual('deploy-two'));
      await page.waitForSelector(`${individual('deploy-two')}[disabled][aria-busy="true"]`);
    }
    check('stage play button is beside its name', await stage.evaluate(el =>
      el.querySelector('.pipeline-graph-stage-header h3').textContent === 'infra-deploy-stage' &&
      !!el.querySelector('.pipeline-graph-stage-header button:not(:disabled)')));
    await page.click(stageAction);
    await page.waitForSelector(`${individual('deploy-three')}[disabled][aria-busy="true"]`);
    for (let i = 0; i < 40 && playRequests.length < 3; i++) await sleep(25);
    check(`manual stage launch sends one request per eligible job on ${path}`,
      [...playRequests].sort().join() === '1111,1112,1113');
    check('other stage jobs remain clickable', await page.$eval(individual('verify-infra'), button => !button.disabled));
    await Promise.all(pendingPlayRequests.splice(0).map(reply => reply()));
    await page.waitForSelector(stageAction, { hidden: true, timeout: 7000 });
    const runningAnimation = await page.$eval(
      'li:has(button[aria-label="Лог задания deploy-one"]) [role="img"] span',
      el => getComputedStyle(el).animationName,
    );
    check('running status animates once GitLab accepts the job', runningAnimation !== 'none');
    await page.keyboard.press('Escape');
  }
  await page.goto(BASE + '/repository/1/merge-requests/156', { waitUntil: 'networkidle0' });
  await page.click('section[aria-label="Пайплайн MR"] button[aria-haspopup="dialog"]');
  await page.waitForSelector('.pipeline-manager-history button[data-pipeline-id="4818"]');
  await page.click('.pipeline-manager-history button[data-pipeline-id="4818"]');
  for (const action of ['retry', 'cancel']) {
    const label = action === 'retry' ? 'Повторить' : 'Остановить';
    const button = `.pipeline-manager button[aria-label="${label} пайплайн #4818"]`;
    await page.waitForSelector(button, { visible: true, timeout: 5000 });
    const submitted = page.waitForResponse(response =>
      new URL(response.url()).pathname.endsWith(`/pipelines/4818/${action}`) &&
      response.request().method() === 'POST', { timeout: 5000 });
    await page.click(button);
    check(`manager can ${action} the selected run with write permissions`, (await submitted).ok());
  }
  await page.keyboard.press('Escape');
} catch (error) {
  check('parallel job actions and manual stage launch', false, String(error));
} finally {
  await Promise.allSettled(pendingPlayRequests.splice(0).map(reply => reply()));
  testDeploymentActions = false;
}

async function checkMrMetadata() {
try {
  await resetSnapshots();
  testMrMetadata = true;
  await page.setViewport({ width: 1280, height: 800 });
  const mrUrl = BASE + '/repository/1/merge-requests/156';
  approvalsByIid.set(156, { approvals_required: 4, approvals_left: 3, approved_by: [{ user: metadataUsers[1] }] });
  assignedReviewers.add('second.reviewer');
  await page.goto(mrUrl, { waitUntil: 'networkidle0' });
  const addReviewers = '.mr-review-people button[aria-label="Добавить ревьюеров"]';
  const addLabels = 'button[aria-label="Добавить лейблы"]';
  const dialog = 'dialog[open]';
  const reviewerPopup = '.mr-reviewer-popup';
  let picker = reviewerPopup;
  const pick = (name, pressed) => page.waitForFunction((picker, name, pressed) =>
    [...document.querySelectorAll(picker + ' button[aria-pressed]')]
      .find(button => !button.disabled && button.textContent.includes(name) && button.getAttribute('aria-pressed') === String(pressed)) ?? false,
  { timeout: 5000 }, picker, name, pressed);
  const choose = async (name, pressed) => { const button = await pick(name, pressed); await button.asElement().click(); };
  const approvalHelp = 'button[aria-label="Кто может одобрить?"]';
  // The metadata query can still be rendering after the initial page settles.
  await page.waitForSelector(approvalHelp, { visible: true, timeout: 10000 });
  check('approval help is a text-sized icon immediately after the count',
    await page.$eval(approvalHelp, button => {
      const count = button.previousElementSibling.querySelector('strong');
      const icon = button.getBoundingClientRect();
      const number = count.getBoundingClientRect();
      return icon.left >= number.right && icon.left - number.right < 10 &&
        Math.abs(icon.top + icon.height / 2 - number.top - number.height / 2) < 2 &&
        icon.width <= parseFloat(getComputedStyle(count).fontSize) + 1 &&
        getComputedStyle(button).backgroundColor === 'rgba(0, 0, 0, 0)';
    }));
  await page.hover(approvalHelp);
  await page.waitForSelector('.mr-approval-help li', { visible: true });
  check('approval help lists only outstanding rules, with missing counts and eligible approvers',
    await page.$eval('.mr-approval-help', popup => {
      const rules = [...popup.querySelectorAll('li')].map(row => row.textContent);
      return rules.length === 2 && rules[0].includes('Code Owners') && rules[0].includes('Ещё нужно: 2') &&
        rules[0].includes('Review Candidate') && rules[1].includes('Security Approver') && !popup.textContent.includes('Frontend');
    }));
  await page.hover('.mr-approval-help');
  await sleep(200);
  check('approval hover stays open while the pointer moves into the help panel',
    Boolean(await page.$('.mr-approval-help')));
  await page.mouse.move(1, 1);
  await page.waitForSelector('.mr-approval-help', { hidden: true });
  await page.click(approvalHelp);
  await page.mouse.move(1, 1);
  await sleep(200);
  check('click keeps approval help open after moving the pointer away',
    Boolean(await page.$('.mr-approval-help')));
  await page.keyboard.press('Escape');
  await page.waitForSelector('.mr-approval-help', { hidden: true });
  check('reviewer picker has a circular plus at the start of the list',
    await page.$eval(addReviewers, button => {
      const box = button.getBoundingClientRect();
      return button.closest('li') === button.closest('ul').firstElementChild &&
        box.width === box.height &&
        parseFloat(getComputedStyle(button).borderRadius) >= box.width / 2 &&
        button.getAttribute('aria-haspopup') === 'dialog';
    }));
  const contextPanel = '.mr-context-panel';
  const contextDetails = `${contextPanel} > .mr-context-details`;
  // Reproduce the short sidebar whose own content does not need scrolling.
  await page.$eval(contextDetails, el => el.style.display = 'none');
  const contextSize = () => page.$eval(contextPanel, el => [
    el.clientWidth, el.scrollWidth, el.clientHeight, el.scrollHeight, el.scrollTop,
  ]);
  const contextBefore = await contextSize();
  await page.click(addReviewers);
  const search = await page.waitForSelector(`${reviewerPopup} input[type=search]`);
  check('reviewer popup is anchored to the plus and focuses search without opening a modal',
    !await page.$(dialog) && await search.evaluate(input => {
      const popup = input.closest('[role="dialog"]');
      const anchor = popup.parentElement.firstElementChild.getBoundingClientRect();
      const bounds = popup.getBoundingClientRect();
      const gap = bounds.top > anchor.bottom ? bounds.top - anchor.bottom : anchor.top - bounds.bottom;
      return document.activeElement === input && Math.abs(bounds.left - anchor.left) < 1 &&
        gap > 0 && gap < 12 && bounds.right <= innerWidth;
    }));
  await pick('Team Member 12', false);
  await pick('Security Approver', false);
  const contextAfter = await contextSize();
  const contextUnchanged = contextBefore[2] === contextBefore[3] &&
    JSON.stringify(contextBefore) === JSON.stringify(contextAfter);
  check('opening the reviewer picker does not add scroll to the context panel',
    contextUnchanged, contextUnchanged ? '' : JSON.stringify({ contextBefore, contextAfter }));
  check('the reviewer picker stays within the viewport and is not clipped by the context panel',
    await page.$eval(reviewerPopup, popup => {
      const { left, right, top, bottom } = popup.getBoundingClientRect();
      const x = (left + right) / 2;
      const contextBottom = document.querySelector('.mr-context-panel').getBoundingClientRect().bottom;
      return left >= 0 && right <= innerWidth && top >= 0 && bottom > contextBottom && bottom <= innerHeight &&
        popup.contains(document.elementFromPoint(x, top + 4)) &&
        popup.contains(document.elementFromPoint(x, bottom - 4));
    }));
  await page.$eval(contextDetails, el => el.style.removeProperty('display'));
  check('eligible users for unmet rules appear first, even outside the project user results',
    await page.$eval(reviewerPopup, popup => {
      const rows = [...popup.querySelectorAll('ul[aria-label="Можно добавить"] button[aria-pressed]')];
      return rows[0].textContent.includes('Review Candidate') &&
        rows[0].querySelector('[title="Для одобрения: Code Owners, Security"]')?.textContent === 'Code Owners+1' &&
        rows[1].textContent.includes('Security Approver') &&
        rows[1].querySelector('[title="Для одобрения: Security"]')?.textContent === 'Security' &&
        rows.some(row => row.textContent.endsWith('@team.member.1') && !row.textContent.includes('Для одобрения'));
    }));
  check('only the reviewer results scroll, leaving search and the filter in place',
    await page.$eval(reviewerPopup, popup => {
      const results = popup.querySelector('.mr-reviewer-results');
      const input = popup.querySelector('input');
      const top = input.getBoundingClientRect().top;
      results.scrollTop = results.scrollHeight;
      const fixed = results.scrollTop > 0 && popup.scrollTop === 0 && input.getBoundingClientRect().top === top;
      results.scrollTop = 0;
      return fixed;
    }));
  const filter = `${reviewerPopup} button[data-rule-trigger]`;
  const ruleMenu = `${reviewerPopup} .mr-approval-menu`;
  await page.waitForSelector(filter);
  await page.focus(filter);
  await page.keyboard.press('ArrowDown');
  await page.waitForSelector(ruleMenu);
  check('each rule shows its approval progress before selection', await page.$eval(ruleMenu, menu => {
    const labels = [...menu.querySelectorAll('button')].map(button => button.textContent.trim());
    return labels[0] === 'Все кандидаты' && labels[1].includes('0 из 2') && labels[2].includes('1 из 1');
  }));
  await page.keyboard.press('ArrowDown');
  await page.keyboard.press('Enter');
  await page.waitForSelector(ruleMenu, { hidden: true });
  await pick('Review Candidate', false);
  check('approval rules narrow candidates without hiding assigned reviewers',
    await page.$eval(reviewerPopup, el =>
      el.querySelector('ul[aria-label="Назначенные"]').textContent.includes('Second Reviewer') &&
      !el.querySelector('ul[aria-label="Можно добавить"]').textContent.includes('Team Member') &&
      el.querySelector('[data-rule-trigger]').getAttribute('aria-label').includes('Одобрения: 0 из 2')));
  await page.click(filter);
  await page.waitForSelector(ruleMenu);
  await page.keyboard.press('Escape');
  await page.waitForSelector(ruleMenu, { hidden: true });
  check('Escape dismisses only the approval rules and restores focus', await page.$eval(filter, button =>
    button === document.activeElement && button.getAttribute('aria-expanded') === 'false'));
  await page.click(filter);
  await page.waitForSelector(ruleMenu);
  await page.keyboard.press('Home');
  await page.keyboard.press('Enter');
  await search.type('@review.candidate');
  await page.waitForRequest(req => new URL(req.url()).searchParams.get('search') === 'review.candidate');
  await pick('Review Candidate', false);
  await page.keyboard.press('ArrowDown');
  check('Arrow Down moves from search to the matching reviewer', await page.evaluate(() =>
    document.activeElement.matches('button[aria-pressed="false"]') &&
    document.activeElement.textContent.includes('Review Candidate')));
  await page.keyboard.press('Enter');
  await pick('Review Candidate', true);
  const candidateRow = '.mr-reviewer button[aria-label="Убрать Review Candidate из ревьюеров"]';
  await page.waitForSelector(candidateRow);
  await search.focus();
  await page.keyboard.press('End');
  await page.keyboard.down('Shift');
  await page.keyboard.press('Home');
  await page.keyboard.up('Shift');
  await page.keyboard.press('Backspace');
  await pick('Second Reviewer', true);
  check('reviewer picker keeps multiple reviewers selected in the same popup',
    Boolean(await pick('Review Candidate', true)));
  await page.click(`${reviewerPopup} button[aria-label="Запросить повторное ревью у Review Candidate"]`);
  await page.waitForFunction(selector => document.querySelector(selector)?.textContent.includes('Повторное ревью запрошено'), {}, reviewerPopup);
  await choose('Review Candidate', true);
  await pick('Review Candidate', false);
  await page.waitForSelector(candidateRow, { hidden: true });
  await search.focus();
  await page.keyboard.press('Escape');
  await page.waitForSelector(reviewerPopup, { hidden: true });
  check('Escape closes the reviewer popup and restores focus', await page.$eval(addReviewers, button =>
    button === document.activeElement && button.getAttribute('aria-expanded') === 'false'));
  await page.click(addReviewers);
  await page.waitForSelector(reviewerPopup);
  await page.mouse.click(2, 200);
  await page.waitForSelector(reviewerPopup, { hidden: true });
  check('reviewer can be added, re-requested and removed independently', metadataMutations.some(entry => entry[0] === 'rereview' && entry[1].endsWith('/501')) && [...assignedReviewers].join() === 'second.reviewer');
  const removeButton = 'button[aria-label="Убрать Second Reviewer из ревьюеров"]';
  const removeReviewer = `.mr-review-people ${removeButton}`;
  const reviewerRow = `.mr-review-people li:has(${removeButton})`;
  const removeOpacity = () => page.$eval(removeReviewer, button => getComputedStyle(button).opacity);
  await page.mouse.move(1, 1);
  check('inline reviewer removal is hidden at rest', await removeOpacity() === '0');
  await page.hover(reviewerRow);
  check('hovering a reviewer reveals the remove button', await removeOpacity() === '1');
  await page.mouse.move(1, 1);
  await page.focus(removeReviewer);
  check('keyboard focus also reveals the remove button', await removeOpacity() === '1');
  await page.hover(reviewerRow);
  await page.click(removeReviewer);
  await page.waitForSelector(reviewerRow, { hidden: true, timeout: 5000 });
  check('inline removal unassigns the selected reviewer without opening the picker',
    metadataMutations.some(entry => entry.join() === 'reviewer,second.reviewer,REMOVE') && !await page.$(reviewerPopup));
  const suggestion = '.mr-label-suggestion';
  const readySuggestion = `${suggestion}[aria-label="Добавить лейбл workflow::ready"]`;
  const removeReadyLabel = 'button[aria-label="Убрать лейбл workflow::ready"]';
  await page.waitForSelector(readySuggestion);
  check('labels suggest the last four eligible catalog entries across pages', await page.$$eval(suggestion, buttons =>
    buttons.map(button => button.getAttribute('aria-label')).join(',') ===
      ['bug', 'documentation', 'enhancement', 'workflow::ready'].map(name => 'Добавить лейбл ' + name).join(',') &&
    buttons.every(button => Number(getComputedStyle(button).opacity) < 1)));
  check('the compact label picker trigger is the first chip-list item', await page.$eval(addLabels, button =>
    button.closest('li') === button.closest('ul').firstElementChild &&
    button.getBoundingClientRect().width === 24));
  await page.click(readySuggestion);
  await page.waitForSelector(`${removeReadyLabel}:not(:disabled)`);
  await page.waitForSelector(`${suggestion}[aria-label="Добавить лейбл needs tests"]`);
  check('clicking a suggestion applies it and replenishes the suggestions',
    appliedLabels.has(11) && !await page.$(readySuggestion) && !await page.$(dialog));
  const readyLabel = `li:has(> ${removeReadyLabel})`;
  await page.mouse.move(1, 1);
  const labelRemoveOpacity = () => page.$eval(removeReadyLabel, button => getComputedStyle(button).opacity);
  check('the applied label remove button is hidden at rest', await labelRemoveOpacity() === '0');
  await page.hover(readyLabel);
  check('hovering a label shows its remove button', await labelRemoveOpacity() === '1');
  await page.click(removeReadyLabel);
  await page.waitForSelector(readySuggestion);
  check('inline label removal unassigns it without opening the picker',
    !appliedLabels.has(11) && !await page.$(removeReadyLabel) && !await page.$(dialog));
  picker = '.mr-label-popup';
  await page.click(addLabels);
  const labelSearch = await page.waitForSelector(`${picker} input[type=search]`);
  check('label popup is anchored to the plus and focuses search without opening a modal',
    !await page.$(dialog) && await labelSearch.evaluate(input => {
      const popup = input.closest('[role="dialog"]');
      const anchor = popup.parentElement.firstElementChild.getBoundingClientRect();
      const bounds = popup.getBoundingClientRect();
      const gap = bounds.top > anchor.bottom ? bounds.top - anchor.bottom : anchor.top - bounds.bottom;
      return document.activeElement === input && Math.abs(bounds.left - anchor.left) < 1 &&
        gap > 0 && gap < 12 && bounds.right <= innerWidth;
    }));
  await page.keyboard.press('Escape');
  await page.waitForSelector(picker, { hidden: true });
  check('Escape closes the labels popup and restores focus', await page.$eval(addLabels, button =>
    button === document.activeElement && button.getAttribute('aria-expanded') === 'false'));
  await page.click(addLabels);
  await page.waitForSelector(picker);
  await page.mouse.click(2, 200);
  await page.waitForSelector(picker, { hidden: true });
  await page.click(addLabels);
  await choose('Ready to review', false);
  await pick('Ready to review', true);
  check('MR label picker excludes archived labels', !await page.$eval(picker, el => el.textContent.includes('archived example')));
  await choose('Ready to review', true);
  await pick('Ready to review', false);
  await page.type(`${picker} input[type=search]`, 'priority::high');
  await page.click(`${picker} button::-p-text(Новый лейбл проекта)`);
  await page.waitForSelector(`${picker} textarea`);
  await page.type(`${picker} textarea`, 'Needs attention');
  await page.$eval(`${picker} input[type="color"]`, input => {
    Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value').set.call(input, '#aa3311');
    input.dispatchEvent(new Event('change', { bubbles: true }));
  });
  await page.click(`${picker} button[type=submit]`);
  await page.waitForSelector(`${picker} input[type=search]`);
  await page.keyboard.press('Escape');
  await page.waitForSelector(picker, { hidden: true });
  await page.goto(mrUrl, { waitUntil: 'networkidle0' });
  await page.waitForSelector('main span[title="Needs attention"]');
  check('MR labels can be added, removed, created and persisted with color',
    metadataMutations.some(entry => entry.join() === 'label,11,APPEND') &&
    metadataMutations.some(entry => entry.join() === 'label,11,REMOVE') &&
    metadataMutations.some(entry => entry.join() === 'create,priority::high,#aa3311,Needs attention') &&
    appliedLabels.has(13));
  await page.setViewport({ width: 390, height: 640, isMobile: true, hasTouch: true });
  await page.waitForSelector(addLabels, { visible: true });
  await page.waitForSelector('.workbench-footer', { visible: true });
  await page.$eval(addLabels, button => {
    const footer = document.querySelector('.workbench-footer').getBoundingClientRect();
    window.scrollTo({
      top: scrollY + button.getBoundingClientRect().bottom - footer.top + 24,
      behavior: 'instant',
    });
  });
  await page.locator(addLabels).setTimeout(5000).click();
  await page.waitForSelector(picker, { visible: true });
  check('on a narrow viewport the label popup opens upward when space below is tight', await page.$eval(picker, popup => {
    const anchor = popup.parentElement.firstElementChild.getBoundingClientRect();
    const bounds = popup.getBoundingClientRect();
    return bounds.bottom < anchor.top && bounds.top >= 0 && bounds.left >= 0 && bounds.right <= innerWidth;
  }));
  await page.setViewport({ width: 1280, height: 800 });
  metadataCanUpdate = false;
  assignedReviewers.add('second.reviewer');
  await page.goto(mrUrl, { waitUntil: 'networkidle0' });
  check('read-only MR shows the labels but no edit controls',
    Boolean(await page.$('main span[title="Needs attention"]')) && !await page.$(addLabels) && !await page.$(addReviewers) &&
    !await page.$(removeReviewer) && !await page.$(suggestion) && !await page.$('.mr-label-remove'));
} catch (error) {
  check('MR metadata management', false, String(error));
} finally {
  testMrMetadata = false;
  approvalsByIid.delete(156);
}
}

await checkMrMetadata();

try {
  await page.setViewport({ width: 1280, height: 800 });
  await page.goto(`${BASE}/repository/4`, { waitUntil: 'domcontentloaded' });
  const repoCrumbs = 'nav[aria-label="Путь к проекту"]';
  const groupCrumbs = 'nav[aria-label="Путь к группе"]';
  const rootLink = 'a[href^="/group/oneui?"]';
  const nestedLink = 'a[href^="/group/oneui%2Ffrontend?"]';
  const repoLink = 'main a[href^="/repository/4?"]';
  await page.waitForSelector(`${repoCrumbs} ${nestedLink}`);
  check('breadcrumb separates both groups and places the icon before nova',
    await page.$eval(repoCrumbs, nav => {
      const [root, nested, repo] = nav.querySelectorAll('a, button');
      return root.textContent === 'oneui' && nested.textContent === 'frontend' &&
        repo.textContent.endsWith('nova') && repo.firstElementChild?.nextElementSibling?.textContent === 'nova';
    }));
  await page.locator(`${repoCrumbs} ${nestedLink}`).setTimeout(5000).click();
  await page.waitForSelector(repoLink);
  check('frontend opens its own page with the nova repository',
    new URL(page.url()).pathname === '/group/oneui%2Ffrontend');
  await page.reload({ waitUntil: 'domcontentloaded' });
  await page.waitForSelector(repoLink);
  await page.locator(`${groupCrumbs} ${rootLink}`).setTimeout(5000).click();
  await page.waitForSelector(`main ${nestedLink}`);
  check('oneui opens the parent group with a frontend subgroup',
    new URL(page.url()).pathname === '/group/oneui');
  await page.locator(`main ${nestedLink}`).setTimeout(5000).click();
  await page.waitForSelector(repoLink);
  await page.locator(repoLink).setTimeout(5000).click();
  await page.waitForSelector(`${repoCrumbs} ${rootLink}`);
  await page.locator(`${repoCrumbs} ${rootLink}`).setTimeout(5000).click();
  await page.waitForSelector(`main ${nestedLink}`);
  check('oneui also opens directly from the repository breadcrumb',
    new URL(page.url()).pathname === '/group/oneui');
  const mrList = '/repository/4/merge-requests';
  const mrCrumbs = 'nav.workbench-breadcrumbs[aria-label="Путь к проекту"]';
  const placement = nav => {
    const { x, y, height } = nav.getBoundingClientRect();
    return { x, y, height };
  };
  await page.goto(BASE + mrList, { waitUntil: 'domcontentloaded' });
  await page.waitForSelector(mrCrumbs, { visible: true });
  const listPlacement = await page.$eval(mrCrumbs, placement);
  await page.goto(BASE + mrList + '/1', { waitUntil: 'domcontentloaded' });
  await page.waitForSelector(`${mrCrumbs} [aria-current="page"]`, { visible: true });
  check('MR detail keeps the list breadcrumb in the same place and adds its number',
    JSON.stringify(await page.$eval(mrCrumbs, placement)) === JSON.stringify(listPlacement) &&
      await page.$eval(`${mrCrumbs} [aria-current="page"]`, crumb => crumb.textContent === '!1') &&
      await page.$(`main ${repoCrumbs}`) === null &&
      await page.$('.workbench-sidebar') === null);
  for (const [link, pathname, destination] of [
    [rootLink, '/group/oneui', `main ${nestedLink}`],
    [nestedLink, '/group/oneui%2Ffrontend', repoLink],
    ['button[title="oneui/frontend/nova"]', '/repository/4', 'main > section'],
    ['a::-p-text(Мерж-реквесты)', mrList, 'section[aria-labelledby="mr-list-heading"]'],
  ]) {
    await page.waitForSelector(`${mrCrumbs} ${link}`, { visible: true, timeout: 5000 });
    await page.locator(`${mrCrumbs} ${link}`).setTimeout(5000).click();
    await page.waitForSelector(destination, { visible: true, timeout: 5000 });
    check(`MR breadcrumb opens ${pathname}`, new URL(page.url()).pathname === pathname);
    await page.goBack({ waitUntil: 'domcontentloaded' });
  }
} catch (error) {
  check('group breadcrumb navigation', false, String(error));
}

try {
  await page.setViewport({ width: 1920, height: 800 });
  await page.goto(BASE + '/group/oneui', { waitUntil: 'domcontentloaded' });
  const workspace = '.group-workspace';
  const expandFrontend = `${workspace} button[aria-label="Развернуть frontend"]`;
  const expandDelivery = `${workspace} button[aria-label="Развернуть Delivery"]`;
  const project = `${workspace} a[href^="/repository/3?"]`;
  await page.waitForSelector(expandFrontend, { visible: true });
  check('the group explorer uses the full width and starts collapsed', await page.$eval(workspace, element =>
    element.getBoundingClientRect().width === document.documentElement.clientWidth) &&
    !await page.$(`${workspace} a[href^="/repository/4?"]`));
  await page.click(expandFrontend);
  await page.waitForSelector(expandDelivery, { visible: true });
  await page.focus(expandDelivery);
  await page.keyboard.press('Enter');
  await page.waitForSelector(project, { visible: true });
  check('subgroups expand across multiple levels without leaving the group', new URL(page.url()).pathname === '/group/oneui');
  await page.setViewport({ width: 320, height: 800 });
  check('nested rows fit a narrow screen', await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth));
  await page.click(`${workspace} .group-tree-collapse`);
  await page.waitForSelector(project, { hidden: true });
  check('collapse all hides the expanded branches', Boolean(await page.$(expandFrontend)));
} catch (error) {
  check('expandable group explorer', false, String(error));
}

await resetSnapshots();
await checkGroupTreeColumns({ page, base: BASE, check });
await checkGroupTreeKeyboard({ page, base: BASE, check });

try {
  const header = 'header[aria-label="Сводка merge request"]';
  const close = `${header} ::-p-aria([name="Закрыть"][role="button"])`;
  const merge = `${header} ::-p-aria([name="Смержить"][role="button"])`;
  const waitForState = state => page.waitForFunction((selector, expected) =>
    [...document.querySelectorAll(`${selector} span`)].some(el => el.textContent === expected),
  { timeout: 5000 }, header, state);

  await page.goto(BASE + '/repository/1/merge-requests/11', { waitUntil: 'domcontentloaded' });
  await openMrActions(page, header);
  await page.waitForSelector(close, { visible: true });
  check('draft stripe spans the title and branch row below the repository path',
    await page.$eval(`${header} [data-mr-state="draft"]`, title => {
      const label = title.querySelector('[data-mr-status-label]');
      const path = document.querySelector('.workbench-breadcrumbs');
      const from = title.querySelector('button[aria-label^="Скопировать исходную ветку"]');
      const to = title.querySelector('button[aria-label^="Скопировать целевую ветку"]');
      const activeIcon = document.querySelector('.workbench-tab-target[aria-current="page"] svg');
      const style = getComputedStyle(title);
      return label.textContent === 'Черновик' && label.querySelector('svg') &&
        path?.getBoundingClientRect().top < label.getBoundingClientRect().top &&
        from && to && from.getBoundingClientRect().top >= title.querySelector('h1').getBoundingClientRect().bottom &&
        getComputedStyle(label).backgroundColor !== 'rgba(0, 0, 0, 0)' &&
        activeIcon && getComputedStyle(activeIcon).color === style.color &&
        style.borderInlineStartWidth === '4px' && style.borderInlineStartColor === style.color;
    }));
  check('draft merge is disabled and does not send a mutation', await page.$eval(merge, button =>
    button.disabled && button.tagName === 'BUTTON') && mergeInputs.length === 0);
  await page.click(close);
  await page.waitForSelector(`${header} dialog[open]`);
  await page.locator(`${header} dialog ::-p-aria([name="Отмена"][role="button"])`).click();
  await page.waitForSelector(`${header} dialog[open]`, { hidden: true });
  check('Cancel does not close the MR', closeWrites.length === 0);
  await openMrActions(page, header);
  await page.click(close);
  await page.locator(`${header} dialog ::-p-aria([name="Закрыть мерж-реквест"][role="button"])`).click();
  await waitForState('Закрыт');
  check('closing an MR updates both its stripe and active tab icon color',
    await page.$eval(`${header} [data-mr-state="closed"]`, title => {
      const style = getComputedStyle(title);
      const activeIcon = document.querySelector('.workbench-tab-target[aria-current="page"] svg');
      return style.borderInlineStartWidth === '4px' &&
        style.borderInlineStartColor === style.color && activeIcon &&
        getComputedStyle(activeIcon).color === style.color;
    }));
  check('Close sends state_event only on confirmation and hides the MR actions',
    closeWrites.length === 1 && closeWrites[0].iid === 11 &&
    closeWrites[0].body.state_event === 'close' && await page.$(close) === null &&
    await page.$(merge) === null);
  await page.click('.workbench-tab-home');
  await page.waitForSelector('.workbench-tab-home[aria-current="page"]', { timeout: 5000 });
  check('the closed MR tab keeps its status color when inactive',
    Boolean(await page.$('.workbench-tab-target[title$="Refine navigation"]:not([aria-current]) svg[class*="--color-danger-fg"]')));
} catch (error) {
  check('merge request lifecycle actions', false, String(error));
}

await runMergeDialog();

try {
  const viewport = page.viewport();
  const path = '/repository/2/pipelines';
  const mrPath = '/repository/1/merge-requests/156';
  const tab = '.workbench-tab-target[title*="beta · Пайплайны"]';
  const menu = '[role="menu"][aria-label="Действия вкладки"]';
  const openRepo = `${menu} button::-p-text(Открыть репозиторий)`;
  const closeOthers = `${menu} button::-p-text(Закрыть другие вкладки)`;
  const openPath = pathname => page.goto(`${BASE}${pathname}?account=${primaryConnection.id}`, { waitUntil: 'domcontentloaded' });
  const tabCount = () => page.$$eval('.workbench-tab-target', items => items.length);

  try {
    await page.setViewport({ width: 1280, height: 760 });
    await openPath(path);
    await page.waitForSelector(tab, { visible: true, timeout: 5000 });
    await openPath(mrPath);
    await page.waitForSelector('.workbench-tab-target[aria-current="page"]', { timeout: 5000 });
    const count = await tabCount();
    await page.click(tab, { button: 'right' });
    await page.waitForSelector(menu, { visible: true, timeout: 3000 });
    check('right click opens both actions on an inactive tab without selecting it',
      new URL(page.url()).pathname === mrPath && count > 1 &&
      Boolean(await page.$(openRepo)) && Boolean(await page.$(closeOthers)) &&
      await page.$eval(tab, button => button.getAttribute('aria-expanded') === 'true'));
    await page.keyboard.press('Escape');
    await page.waitForSelector(menu, { hidden: true });
    check('Escape returns focus to the tab', await page.$eval(tab, el => el === document.activeElement));
    await page.keyboard.down('Shift');
    await page.keyboard.press('F10');
    await page.keyboard.up('Shift');
    await page.waitForSelector(menu, { visible: true, timeout: 3000 });
    await page.keyboard.press('ArrowDown');
    check('keyboard can open and navigate the tab menu',
      await page.$eval(closeOthers, el => el === document.activeElement));
    await page.locator('main h1').setTimeout(5000).click();
    await page.waitForSelector(menu, { hidden: true });

    await page.click(tab, { button: 'right' });
    await page.click(openRepo);
    await page.waitForFunction(account => location.pathname === '/repository/2' &&
      new URLSearchParams(location.search).get('account') === account, { timeout: 5000 }, primaryConnection.id);
    check('Open repository uses the tab’s project and account without closing tabs', await tabCount() === count);
    await openPath(mrPath);
    await page.waitForSelector(tab, { visible: true });
    await page.click(tab, { button: 'right' });
    await page.waitForSelector(menu, { visible: true });
    if (screenshotDir) await page.screenshot({
      path: `${screenshotDir}/githome-tab-menu.png`,
      clip: { x: 0, y: 0, width: 1280, height: 155 },
    });
    await page.click(closeOthers);
    await page.waitForFunction((tab, path) =>
      location.pathname === path && document.querySelectorAll('.workbench-tab-target').length === 1 &&
      document.querySelector(tab)?.getAttribute('aria-current') === 'page', { timeout: 5000 }, tab, path);
    check('Close other tabs keeps and activates the chosen tab and keeps Home', Boolean(await page.$('.workbench-tab-home')));
    await page.click(tab, { button: 'right' });
    check('Close other tabs is disabled when only one tab is open', await page.$eval(closeOthers, button => button.disabled));
    await page.keyboard.press('Escape');
  } finally {
    await page.setViewport(viewport);
  }
} catch (error) {
  check('workspace tab context menu', false, String(error));
}

try {
  await checkRequestDescription({ page, base: BASE, check, screenshotDir });
} catch (error) {
  check('expandable MR description', false, String(error));
}

try {
  for (const [path, selector, max, activeTab] of [
    ['/', '.home-dashboard', null],
    ['/repository/1', 'main > section', null, 'Обзор'],
    ['/repository/1/merge-requests', 'section[aria-labelledby="mr-list-heading"]', null, 'Мерж-реквесты'],
    ['/repository/1/pipelines', 'section[aria-labelledby="pipelines-heading"]', null, 'Пайплайны'],
    ['/', '.home-welcome', 672],
  ]) {
    if (selector === '.home-welcome') {
      await page.removeScriptToEvaluateOnNewDocument(connectionSetup);
      await page.evaluate(() => localStorage.removeItem('githome:connections'));
    }
    await page.setViewport({ width: 1920, height: 800 });
    await page.goto(BASE + path, { waitUntil: 'domcontentloaded' });
    const container = await page.waitForSelector(selector, { visible: true, timeout: 5000 });
    if (activeTab) {
      const current = await page.$$eval('.workbench-sections button[aria-current="page"]',
        buttons => buttons.map(button => button.querySelector('.workbench-section-label').textContent.trim()));
      check(`Only the ${activeTab} tab is active`, current.length === 1 && current[0] === activeTab);
      check(`${activeTab} navigation sits to the left of the content`,
        await page.$eval('.workbench-sections', nav => {
          const bounds = nav.getBoundingClientRect();
          const main = document.querySelector('.workbench-main').getBoundingClientRect();
          return bounds.right <= main.left && bounds.top === main.top &&
            nav.firstElementChild.getBoundingClientRect().bottom <=
              nav.lastElementChild.getBoundingClientRect().top;
        }));
    }
    const desktop = await container.boundingBox();
    const fitsDesktop = max
      ? desktop?.width === max && desktop.x === (1920 - max) / 2
      : await container.evaluate(element => {
        const main = element.closest('main');
        const style = getComputedStyle(main);
        const available = main.clientWidth - parseFloat(style.paddingLeft) - parseFloat(style.paddingRight);
        return available > 1440 && Math.abs(element.getBoundingClientRect().width - available) < 1;
      });
    await page.setViewport({ width: 320, height: 800 });
    const mobile = await container.boundingBox();
    const sidebarWidth = activeTab
      ? await page.$eval('.workbench-sidebar', sidebar => sidebar.offsetWidth)
      : 0;
    check(`Page width stays responsive for ${selector}`, fitsDesktop &&
      mobile?.width >= 290 - sidebarWidth && mobile.width <= 300 - sidebarWidth &&
      Math.abs(mobile.x - (320 + sidebarWidth - mobile.width) / 2) < 1 &&
      (!activeTab || sidebarWidth > 0 && sidebarWidth <= 50));
    if (selector === '.home-dashboard') {
      check('home does not overflow at 320px', await page.evaluate(() =>
        document.documentElement.scrollWidth <= window.innerWidth));
      await page.setViewport({ width: 1920, height: 800 });
      const recentRequest = await page.waitForSelector('.home-recent-row', { visible: true });
      const reference = await recentRequest.evaluate(row =>
        row.textContent.match(/!(\d+)\s*$/)?.[1]);
      await recentRequest.click();
      await page.waitForFunction(iid => location.pathname.endsWith(`/merge-requests/${iid}`), {}, reference);
      check('home opens a recently visited merge request', Boolean(reference));
      await page.goto(BASE, { waitUntil: 'domcontentloaded' });
      await page.waitForSelector('button[aria-label="Пайплайны проекта group/alpha"]', { visible: true });
      await page.click('button[aria-label="Пайплайны проекта group/alpha"]');
      check('home opens project pipelines directly', new URL(page.url()).pathname === '/repository/1/pipelines');
    }
  }

} catch (error) {
  check('shared maximum page width', false, String(error));
}

check('no page errors', pageErrors.length === 0, pageErrors[0]?.slice(0, 150));
check('no console errors', consoleErrors.length === 0, [...new Set(consoleErrors)].join('\n').slice(0, 1600));

await browser.close();

console.log(failures.length ? `\nFAILED: ${failures.length} check(s)` : '\nOK: all checks passed');
process.exitCode = failures.length ? 1 : 0;
