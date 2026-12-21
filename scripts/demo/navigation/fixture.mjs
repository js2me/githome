import { createHash } from 'node:crypto';
import { basename, dirname } from 'node:path/posix';
import { createTwoFilesPatch } from 'diff';

export const host = 'navigation.gitlab.test';
export const projectId = 77;
export const mrIid = 7;
export const start = `/repository/${projectId}/merge-requests/${mrIid}?view=changes`;
const projectApi = `/api/v4/projects/${projectId}`;
const mrApi = `${projectApi}/merge_requests/${mrIid}`;
const repository = `${projectApi}/repository`;
const head = 'a'.repeat(40);
const simulateIndexFaults = process.env.GITHOME_NAVIGATION_DEMO_FAULTS === '1';
const unavailableSource = 'src/orders/unavailable.ts';
const base = 'b'.repeat(40);
const date = '2026-12-20T10:00:00Z';
const project = {
  id: projectId,
  name: 'Orders',
  path: 'orders',
  path_with_namespace: 'demo/orders',
  name_with_namespace: 'Demo / Orders',
  namespace: { id: 88, kind: 'group', name: 'Demo', path: 'demo' },
  default_branch: 'main',
  web_url: `https://${host}/demo/orders`,
};
const reviewer = { id: 2, name: 'Demo Reviewer', username: 'reviewer', state: 'active' };
const author = { id: 3, name: 'Demo Developer', username: 'developer', state: 'active' };
const mr = {
  id: 101,
  iid: mrIid,
  project_id: projectId,
  source_project_id: projectId,
  title: 'Add an estimated delivery date',
  description: 'Пример навигации по TypeScript. Найдите счётчики над Order, OrderService и formatOrder или кликните на getEstimate и status.',
  state: 'opened',
  draft: false,
  detailed_merge_status: 'mergeable',
  author,
  reviewers: [],
  assignees: [],
  labels: [],
  source_branch: 'delivery-estimate',
  target_branch: 'main',
  created_at: date,
  updated_at: date,
  web_url: `${project.web_url}/-/merge_requests/${mrIid}`,
  references: { short: `!${mrIid}`, full: `demo/orders!${mrIid}` },
  sha: head,
  diff_refs: { base_sha: base, start_sha: base, head_sha: head },
  changes_count: '2',
  user_notes_count: 0,
};
const demoVersion = {
  id: 91,
  created_at: date,
  state: 'collected',
  base_commit_sha: base,
  start_commit_sha: base,
  head_commit_sha: head,
};

const servicePath = 'src/orders/order-service.ts';
const cardPath = 'src/ui/order-card.tsx';
const headFiles = {
  'README.md': '# Orders\n\nDemo repository for TypeScript code navigation.\n',
  'tsconfig.json': JSON.stringify({
    compilerOptions: { baseUrl: '.', jsx: 'preserve', paths: { '@/*': ['src/*'] } },
  }),
  [servicePath]: `export interface Order {
  id: string;
  status: 'pending' | 'shipped';
}

export class OrderService {
  getEstimate(order: Order): string {
    return order.status === 'shipped' ? 'Today' : 'In 3 days';
  }
}

export function formatOrder(order: Order): string {
  return \`Order \${order.id} · \${order.status}\`;
}
`,
  [cardPath]: `import { formatOrder, type Order, OrderService } from '@/orders/order-service';

const service = new OrderService();

export function OrderCard({ order }: { order: Order }) {
  const title = formatOrder(order);
  const estimate = service.getEstimate(order);
  return <article data-status={order.status}>{title} · {estimate}</article>;
}
`,
  'src/orders/dashboard.ts': `import { formatOrder as label, type Order, OrderService } from '@/orders/order-service';

export function dashboard(orders: Order[]) {
  const service = new OrderService();
  return orders.map((order) => ({
    title: label(order),
    estimate: service.getEstimate(order),
    isReady: order.status === 'shipped',
  }));
}
`,
  'src/orders/report.ts': `import { formatOrder, type Order, OrderService } from '@/orders/order-service';

export function printOrder(order: Order) {
  const orders = new OrderService();
  const eta = orders.getEstimate(order);
  return [formatOrder(order), order.status, eta].join(' / ');
}
`,
  'src/support/ticket.ts': `export interface SupportTicket {
  status: 'open' | 'closed';
}

export function formatStatus(ticket: SupportTicket) {
  return ticket.status;
}
`,
};
const baseFiles = {
  ...headFiles,
  [servicePath]: headFiles[servicePath].replace("'In 3 days'", "'Next week'"),
  [cardPath]: headFiles[cardPath]
    .replace('  const estimate = service.getEstimate(order);\n', '')
    .replace(' · {estimate}', ''),
};

const diffFiles = [servicePath, cardPath].map(path => ({
  old_path: path,
  new_path: path,
  a_mode: '100644',
  b_mode: '100644',
  diff: createTwoFilesPatch(path, path, baseFiles[path], headFiles[path], '', '', { context: 20 })
    .split('\n')
    .slice(4)
    .join('\n')
    .trimEnd(),
}));

const idFor = value => createHash('sha1').update(value).digest('hex');
const treeItem = (type, path) => ({
  id: idFor(path),
  path,
  type,
  name: basename(path),
  mode: type === 'blob' ? '100644' : '040000',
});

const json = (response, status, data, headers = {}) => response
  .writeHead(status, { 'Content-Type': 'application/json; charset=utf-8', ...headers })
  .end(JSON.stringify(data));

function sendTree(response, url, files) {
  const directory = url.searchParams.get('path') || '.';
  const recursive = url.searchParams.get('recursive') === 'true';
  const prefix = directory === '.' ? '' : directory + '/';
  const blobs = Object.keys(files).filter(path => path.startsWith(prefix));
  if (!blobs.length) return json(response, 404, { message: 'Directory not found' });
  const folders = new Set();
  for (const blob of blobs) {
    for (let dir = dirname(blob); dir !== '.' && dir !== directory; dir = dirname(dir)) folders.add(dir);
  }
  const entries = [
    ...[...folders].map(path => treeItem('tree', path)),
    ...blobs.map(path => treeItem('blob', path)),
  ].filter(entry => recursive || dirname(entry.path) === directory)
    .sort((a, b) => a.path.localeCompare(b.path));
  if (simulateIndexFaults && recursive) entries.push(treeItem('blob', unavailableSource));
  const perPage = Number(url.searchParams.get('per_page')) || 20;
  const page = Number(url.searchParams.get('page')) || 1;
  return json(response, 200, entries.slice((page - 1) * perPage, page * perPage), {
    'X-Next-Page': page * perPage < entries.length ? String(page + 1) : '',
  });
}

function sendFile(response, url, path, files) {
  const match = path.match(/\/files\/(.+?)(\/raw)?$/);
  const name = decodeURIComponent(match[1]);
  if (simulateIndexFaults && name === unavailableSource)
    return json(response, 403, { message: 'File unavailable' });
  const content = Object.hasOwn(files, name) ? files[name] : undefined;
  if (content === undefined) return json(response, 404, { message: 'File not found' });
  if (match[2]) return response.writeHead(200, { 'Content-Type': 'text/plain; charset=utf-8' }).end(content);
  return json(response, 200, {
    file_name: basename(name),
    file_path: name,
    blob_id: idFor(content),
    size: Buffer.byteLength(content),
    content: Buffer.from(content).toString('base64'),
    encoding: 'base64',
    ref: url.searchParams.get('ref'),
  });
}

export function mockGitlab(request, response, url) {
  const path = url.pathname.slice(`/git-proxy/${host}`.length);
  if (request.method === 'POST' && path === '/api/graphql') return json(response, 200, { data: {} });
  if (request.method === 'POST' && path === '/api/v4/markdown') {
    return json(response, 200, { html: `<p>${mr.description}</p>` });
  }
  if (request.method !== 'GET' && request.method !== 'HEAD') {
    return json(response, 405, { message: 'Read-only demo' });
  }
  const ref = url.searchParams.get('ref');
  const revisions = { [head]: headFiles, [base]: baseFiles, [mr.source_branch]: headFiles, main: baseFiles, HEAD: baseFiles };
  const files = ref ? revisions[ref] : baseFiles;
  if (path.startsWith(repository) && ref && !Object.hasOwn(revisions, ref)) {
    return json(response, 404, { message: 'Revision not found' });
  }
  if (path === '/api/v4/user') return json(response, 200, reviewer);
  if (path === '/api/v4/projects') return json(response, 200, [project]);
  if (path === projectApi) return json(response, 200, project);
  if (path === `${projectApi}/merge_requests` || path === '/api/v4/merge_requests') return json(response, 200, [mr]);
  if (path === mrApi) return json(response, 200, mr);
  if (path === `${mrApi}/versions`) return json(response, 200, [demoVersion]);
  if (path === `${mrApi}/versions/${demoVersion.id}`) return json(response, 200, { ...demoVersion, diffs: diffFiles });
  if (path.endsWith('/diffs_batch.json')) return json(response, 200, { diff_files: diffFiles });
  if (path === `${mrApi}/diffs`) return json(response, 200, diffFiles);
  if (path === `${mrApi}/approvals`) return json(response, 200, { approved: false, approved_by: [] });
  if (path === `${mrApi}/approval_state`) return json(response, 200, { rules: [] });
  if (path === `${repository}/tree`) {
    if (simulateIndexFaults && url.searchParams.get('recursive') === 'true') {
      setTimeout(() => sendTree(response, url, files), 8000);
      return;
    }
    return sendTree(response, url, files);
  }
  if (path.startsWith(`${repository}/files/`)) return sendFile(response, url, path, files);
  if (path === `${repository}/branches`) {
    return json(response, 200, [
      { name: 'main', default: true, commit: { id: base, short_id: base.slice(0, 8) } },
      { name: mr.source_branch, commit: { id: head, short_id: head.slice(0, 8) } },
    ]);
  }
  const commitId = path.match(new RegExp(`^${repository}/commits/([a-f0-9]{40})$`))?.[1];
  if (commitId) {
    return json(response, 200, {
      id: commitId,
      short_id: commitId.slice(0, 8),
      title: mr.title,
      message: mr.title,
      author_name: author.name,
      created_at: date,
      committed_date: date,
      parent_ids: commitId === head ? [base] : [],
    });
  }
  return json(response, 200, []);
}
