export const host = 'gitlab.demo.invalid';
const faces = [
  { color: '#5e44a8', skin: '#f6c8a6', hair: '#2b183d', shirt: '#e0b9ff' },
  { color: '#407685', skin: '#e9ad88', hair: '#351f23', shirt: '#8ce4c8' },
  { color: '#aa5263', skin: '#8b513c', hair: '#242032', shirt: '#ffc07a' },
];

function avatar(index) {
  const { color, skin, hair, shirt } = faces[index];
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 48 48"><rect width="48" height="48" fill="${color}"/><circle cx="24" cy="20" r="13" fill="${hair}"/><ellipse cx="24" cy="48" rx="20" ry="15" fill="${shirt}"/><rect x="20" y="28" width="8" height="9" rx="3" fill="${skin}"/><ellipse cx="24" cy="22" rx="10" ry="12" fill="${skin}"/><path d="M13 20Q11 6 25 7Q37 8 35 20Q33 15 29 13Q22 20 13 20Z" fill="${hair}"/><circle cx="20" cy="22" r="1" fill="${hair}"/><circle cx="28" cy="22" r="1" fill="${hair}"/><path d="M21 28Q24 31 27 28" fill="none" stroke="${hair}" stroke-linecap="round"/></svg>`;
  return `data:image/svg+xml,${encodeURIComponent(svg)}`;
}

export const people = [
  { id: 9, username: 'anna', name: 'Анна Волкова' },
  { id: 10, username: 'max', name: 'Максим Орлов' },
  { id: 11, username: 'olga', name: 'Ольга Соколова' },
].map((person, index) => ({ ...person, avatar_url: avatar(index) }));
export const labels = [
  { id: 13, name: 'bug', color: '#d73a4a' },
  { id: 14, name: 'UX', color: '#8250df' },
  { id: 15, name: 'backend', color: '#0969da' },
  { id: 16, name: 'documentation', color: '#1a7f37' },
  { id: 17, name: 'workflow::in progress', color: '#d69225' },
];
export const milestones = [{ id: 20, title: 'Релиз 1.1' }, { id: 21, title: 'Релиз 1.2' }];
export const projects = [
  { id: 77, name: 'Демо-проект', path_with_namespace: 'team/demo' },
  { id: 78, name: 'Архив задач', path_with_namespace: 'team/archive' },
].map((project) => ({
  ...project, default_branch: 'main', namespace: { kind: 'group' },
  web_url: `https://${host}/${project.path_with_namespace}`,
  permissions: { project_access: { access_level: 50 } },
}));

export const emptyTime = () => ({
  time_estimate: 0, total_time_spent: 0, human_time_estimate: null, human_total_time_spent: null,
});

export function makeNote(id, body, author = people[0]) {
  return { id, body, author, created_at: new Date().toISOString() };
}

export function makeIssue(project, iid, id, fields = {}) {
  const date = new Date(Date.now() - iid * 3_600_000).toISOString();
  return {
    id, iid, project_id: project.id, title: '', description: null, state: 'opened',
    issue_type: 'issue', author: people[0], assignees: [], labels: [], confidential: false,
    discussion_locked: false, subscribed: false, milestone: null, due_date: null, weight: null,
    created_at: date, updated_at: date, user_notes_count: 0, time_stats: emptyTime(),
    web_url: `${project.web_url}/-/issues/${iid}`, user: { can_edit: true }, ...fields,
  };
}

export function seedIssues() {
  const titles = [
    'Добавить поиск по задачам', 'Починить навигацию с клавиатуры',
    'Обновить инструкцию по выпуску релиза', 'Добавить тёмную тему для графиков',
    'Ускорить загрузку списка проектов', 'Поддержать изображения в комментариях',
    'Показать статус сборки на главной', 'Исправить сброс фильтров',
    'Проверить обработку сетевых ошибок', 'Обновить примеры API',
  ];
  return Array.from({ length: 36 }, (_, index) => {
    const iid = index + 1;
    const label = labels[index % 4].name;
    return makeIssue(projects[0], iid, 1000 + iid, {
      title: titles[index] ?? `Проверить сценарий #${iid}`,
      description: `## Что нужно сделать\n\n${titles[index] ?? 'Проверить работу задач в GitHome'}.\n\n- [x] Воспроизвести сценарий\n- [ ] Подготовить изменения\n\n**Можно свободно редактировать:** это локальные данные.`,
      labels: iid % 4 === 0 || iid === 2 ? [label, labels[4].name] : [label], state: iid % 6 === 0 ? 'closed' : 'opened',
      author: people[index % people.length], due_date: iid % 7 === 0 ? '2026-12-12' : null,
      confidential: iid % 8 === 0, assignees: index % 3 === 0 ? [people[1]] : index % 4 === 1 ? [people[2]] : [],
      milestone: index % 3 === 0 ? milestones[0] : null, weight: index % 3 === 0 ? 3 : null,
    });
  });
}
