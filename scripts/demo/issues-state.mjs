import { labels, makeIssue, makeNote, milestones, people, projects, seedIssues } from './issues-fixtures.mjs';

export function createIssuesState() {
  const issues = new Map(seedIssues().map((issue) => [issue.id, issue]));
  const notes = new Map([[1001, [
    { id: 'thread-1', individual_note: false, notes: [
      makeNote(1, 'Есть предложение добавить фильтр по исполнителю.', people[1]),
      makeNote(2, 'Хорошая идея. Включу это в следующую итерацию.'),
    ] },
    { id: 'note-3', individual_note: true, notes: [makeNote(3, 'Макет готов к проверке.')] },
  ]]]);
  issues.get(1001).user_notes_count = 3;
  return {
    issues, notes, awards: new Map([[1001, [{ id: 4, name: 'thumbsup', user: people[1] }]]]),
    links: new Map([[5, { source: 1001, target: 1002, type: 'blocks' }]]),
    todos: new Set(), serial: 2000, nextIid: new Map([[77, Math.max(...issues.values().map(({ iid }) => iid)) + 1], [78, 1]]),
  };
}

export function findProject(ref) {
  return projects.find((project) => String(project.id) === ref || project.path_with_namespace === ref);
}

export function applyFields(issue, input) {
  for (const field of ['title', 'description', 'confidential', 'discussion_locked', 'weight', 'issue_type']) {
    if (Object.hasOwn(input, field)) issue[field] = input[field];
  }
  if (Object.hasOwn(input, 'due_date')) issue.due_date = input.due_date || null;
  if (Object.hasOwn(input, 'labels')) {
    issue.labels = input.labels.split(',').filter(Boolean);
    for (const name of issue.labels) {
      if (!labels.some((label) => label.name === name)) labels.push({ id: labels.length + 100, name, color: '#59636e' });
    }
  }
  if (input.add_labels) issue.labels = [...new Set([...issue.labels, ...input.add_labels.split(',')])];
  if (input.remove_labels) issue.labels = issue.labels.filter((label) => !input.remove_labels.split(',').includes(label));
  if (Object.hasOwn(input, 'milestone_id')) issue.milestone = milestones.find(({ id }) => id === input.milestone_id) ?? null;
  if ('assignee_id' in input || 'assignee_ids' in input) {
    const ids = input.assignee_ids ?? [input.assignee_id];
    issue.assignees = people.filter(({ id }) => ids.includes(id));
  }
  if (input.state_event) issue.state = input.state_event === 'close' ? 'closed' : 'opened';
  issue.updated_at = new Date().toISOString();
  return issue;
}

export function insertIssue(state, project, fields, original) {
  const iid = state.nextIid.get(project.id);
  state.nextIid.set(project.id, iid + 1);
  const issue = makeIssue(project, iid, ++state.serial);
  if (original) Object.assign(issue, {
    title: original.title, description: original.description, labels: original.labels,
    confidential: original.confidential, assignees: original.assignees,
    due_date: original.due_date, milestone: original.milestone, weight: original.weight,
    issue_type: original.issue_type,
  });
  state.issues.set(issue.id, issue);
  return applyFields(issue, fields);
}

export function filterIssues(state, project, query) {
  const term = query.get('search')?.toLowerCase();
  const requiredLabels = query.get('labels')?.split(',').filter(Boolean);
  const excludedLabels = query.get('not[labels]')?.split(',').filter(Boolean);
  const order = query.get('order_by') ?? 'created_at';
  const direction = query.get('sort') === 'asc' ? 1 : -1;
  const selectedState = query.get('state');
  const assignee = query.get('assignee_username');
  const author = query.get('author_username');
  const milestone = query.get('milestone');
  return [...state.issues.values()].filter((issue) =>
    issue.project_id === project.id &&
    (!selectedState || selectedState === 'all' || issue.state === selectedState) &&
    (!term || (issue.title + ' ' + issue.description + ' #' + issue.iid).toLowerCase().includes(term)) &&
    (!requiredLabels || requiredLabels.every((label) => issue.labels.includes(label))) &&
    (!excludedLabels || excludedLabels.every((label) => !issue.labels.includes(label))) &&
    (!assignee || issue.assignees.some(({ username }) => username === assignee)) &&
    (!author || issue.author.username === author) &&
    (!milestone || issue.milestone?.title === milestone),
  ).sort((a, b) => direction * String(a[order] ?? '').localeCompare(String(b[order] ?? '')));
}
