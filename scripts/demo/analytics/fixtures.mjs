export const host = 'gitlab.analytics.demo.invalid';
export const projectId = 77;
export const account = 'analytics-demo';

const day = 86_400_000;
const hour = 3_600_000;
const today = new Date().setUTCHours(0, 0, 0, 0);
const iso = (time) => new Date(time).toISOString();
const web = `https://${host}/demo/checkout-platform`;
const portraits = [
  ['#436883', '#faad88', '#492b32', '#bc6475'],
  ['#365e53', '#d99b6c', '#322721', '#e1ad68'],
  ['#66568f', '#e9af94', '#292437', '#9578d8'],
  ['#8a574c', '#be7953', '#342e33', '#689c9b'],
  ['#356775', '#f2be99', '#30252d', '#de805c'],
];

function avatar(index) {
  const colors = portraits[index];
  if (!colors) return undefined;
  const [background, skin, hair, shirt] = colors;
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 48 48">
    <rect width="48" height="48" fill="${background}"/>
    <path d="M4 48c2-11 10-16 20-16s18 5 20 16" fill="${shirt}"/>
    <rect x="20" y="27" width="8" height="9" rx="3" fill="${skin}"/>
    ${index % 2 === 0 ? `<rect x="12" y="7" width="24" height="25" rx="10" fill="${hair}"/>` : ''}
    <ellipse cx="24" cy="21" rx="9" ry="11" fill="${skin}"/>
    <path d="M14 20c-4-10 9-17 17-10 4 3 4 7 3 11-2-3-4-6-5-8-4 4-9 5-15 7" fill="${hair}"/>
    <path d="M20 21h1m6 0h1m-6 5q2 2 4 0" stroke="#513640" stroke-linecap="round" fill="none"/>
  </svg>`;
  return `data:image/svg+xml;base64,${Buffer.from(svg).toString('base64')}`;
}
const people = [
  ['Анна Орлова', 'a.orlova'],
  ['Дмитрий Волков', 'd.volkov'],
  ['Майя Ким', 'm.kim'],
  ['Илья Соколов', 'i.sokolov'],
  ['София Ли', 's.lee'],
  ['Никита Романов', 'n.romanov'],
].map(([name, username], index) => ({
  id: index + 1, name, username, state: 'active', avatar_url: avatar(index),
}));

const project = {
  id: projectId, name: 'checkout-platform', path_with_namespace: 'demo/checkout-platform',
  web_url: web, default_branch: 'main', namespace: { kind: 'group' },
  permissions: { project_access: { access_level: 30 } },
};

const topics = [
  ['checkout', 'Показывать стоимость доставки до оплаты'],
  ['payments', 'Повторять оплату после таймаута'],
  ['catalog', 'Ускорить поиск в каталоге'],
  ['observability', 'Добавить метрики для очереди заказов'],
  ['docs', 'Обновить инструкцию по локальному запуску'],
  ['billing', 'Проверять точность округления суммы'],
  ['tests', 'Покрыть тестами возврат средств'],
  ['accessibility', 'Исправить навигацию с клавиатуры'],
  ['cleanup', 'Убрать устаревшие флаги запуска'],
  ['release', 'Обновить зависимости перед релизом'],
];

let seed = 8128;
function random(size) {
  seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
  return Math.floor(seed / 2 ** 32 * size);
}

const requests = [];
const commits = [];
let iid = 420;
for (let age = 0; age < 180; age += 1) {
  const start = today - age * day;
  const weekday = new Date(start).getUTCDay();
  const weekend = weekday === 0 || weekday === 6;
  const count = age === 0 ? 2 : weekend ? random(3) === 0 ? 1 : 0 : random(age < 30 ? 6 : 4);
  for (let index = 0; index < count; index += 1) {
    const [slug, title] = topics[random(topics.length)];
    const id = iid--;
    const key = random(5) < 3 ? `SHOP-${id + 1100}` : '';
    const author = people[[0, 0, 0, 1, 1, 2, 2, 3, 4, 5][random(10)]];
    const branch = ['main', 'main', 'main', 'release/2.8', 'develop'][random(5)];
    const merged = start + (age ? 9 + random(11) : 0) * hour + index * 60_000;
    const elapsed = [0.35, 0.8, 3, 10, 18, 33, 62, 112, 199][random(9)] * hour;
    const sha = id.toString(16).padStart(40, '0');
    requests.push({
      id: 40000 + id, iid: id, project_id: projectId, source_project_id: projectId,
      title: key ? `${key} · ${title}` : title, description: 'Демонстрационный MR. Все данные вымышлены.',
      state: 'merged', source_branch: `feature/${slug}-${id}`, target_branch: branch,
      author, assignees: [author], reviewers: [], labels: [slug],
      merged_at: iso(merged), updated_at: iso(merged), created_at: iso(merged - elapsed),
      sha, web_url: `${web}/-/merge_requests/${id}`, changes_count: id === 414 ? undefined : id === 397 ? '1000+' : String(1 + random(38)),
      diff_refs: { base_sha: 'a'.repeat(40), start_sha: 'a'.repeat(40), head_sha: sha },
    });
  }
  const commitCount = weekend ? count + random(2) : count * 2 + random(age < 30 ? 9 : 6);
  for (let index = 0; index < commitCount; index += 1) {
    const time = iso(start + (age ? 9 + random(11) : 0) * hour + index * 30_000);
    const id = (10000 + age * 100 + index).toString(16).padStart(40, 'a');
    const [slug, title] = topics[random(topics.length)];
    commits.push({
      id, short_id: id.slice(-8), title, message: title, committed_date: time, created_at: time,
      author_name: people[random(people.length)].name, web_url: `${web}/-/commit/${id}`,
      parent_ids: [], trail: slug,
    });
  }
}

function paginated(rows, query) {
  const size = Number(query.get('per_page') || 20);
  const page = Number(query.get('page') || 1);
  return {
    data: rows.slice((page - 1) * size, page * size),
    headers: { 'X-Total': String(rows.length), 'X-Next-Page': page * size < rows.length ? String(page + 1) : '' },
  };
}

export function mockResponse(path, query) {
  const repo = `/projects/${projectId}`;
  if (path === '/user') return { data: people[0] };
  if (path === '/projects') return paginated([project], query);
  if (path === repo || path === '/projects/demo%2Fcheckout-platform') return { data: project };
  if (path === `${repo}/repository/branches`) {
    return paginated(['main', 'develop', 'release/2.8'].map((name) => ({ name, default: name === 'main', merged: true })), query);
  }
  if (path === `${repo}/repository/commits`) {
    return paginated(commits.filter((row) =>
      row.committed_date >= (query.get('since') ?? '') && row.committed_date <= (query.get('until') ?? '\uffff'),
    ), query);
  }
  if (path === `${repo}/merge_requests`) {
    return paginated(requests.filter((row) =>
      (!query.get('state') || ['all', row.state].includes(query.get('state'))) &&
      row.updated_at >= (query.get('updated_after') ?? ''),
    ), query);
  }
  const detail = /^\/projects\/77\/merge_requests\/(\d+)(.*)$/.exec(path);
  if (detail) {
    const request = requests.find((row) => row.iid === Number(detail[1]));
    if (!request) return { status: 404, data: { message: 'Demo MR not found' } };
    if (!detail[2] && query.has('with_stats') && request.changes_count == null) {
      return { status: 403, data: { message: 'File count is unavailable for this demo MR' } };
    }
    if (!detail[2]) return { data: request };
    if (detail[2] === '/approvals') return { data: { approved: true, approvals_left: 0, approved_by: [] } };
    if (detail[2] === '/changes') return { data: { ...request, changes: [] } };
  }
  return { data: [] };
}
