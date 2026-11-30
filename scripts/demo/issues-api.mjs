import { marked } from 'marked';
import { activity, updateTime } from './issues-activity.mjs';
import { labels, milestones, people, projects } from './issues-fixtures.mjs';
import { applyFields, filterIssues, findProject, insertIssue } from './issues-state.mjs';

function page(items, query, response) {
  const size = Math.max(1, Number(query.get('per_page')) || 20);
  const number = Math.max(1, Number(query.get('page')) || 1);
  const pages = Math.ceil(items.length / size);
  response.setHeader('X-Page', number);
  response.setHeader('X-Per-Page', size);
  response.setHeader('X-Total-Pages', pages);
  response.setHeader('X-Total', items.length);
  response.setHeader('X-Next-Page', number < pages ? number + 1 : '');
  return items.slice((number - 1) * size, number * size);
}

export function mockIssuesRequest(state, method, url, body, response) {
  const [root, ref, section, iid, ...rest] = url.pathname.slice('/api/v4/'.length).split('/').map(decodeURIComponent);
  if (root === 'user' && !ref) return people[0];
  if (root === 'markdown' && method === 'POST') return { html: marked.parse(body.text ?? '') };
  if (root === 'todos') return [...state.todos].map((id) => ({ id, target: state.issues.get(id) }));
  if (root === 'merge_requests' || root === 'groups') return [];
  if (root !== 'projects') return null;
  if (!ref) return page(projects, url.searchParams, response);

  const project = findProject(ref);
  if (!project) return null;
  if (!section) return project;
  if (section === 'labels') return page(labels, url.searchParams, response);
  if (section === 'milestones') return page(milestones, url.searchParams, response);
  if (section === 'members') return page(people, url.searchParams, response);
  if (section === 'uploads' && method === 'POST') {
    return { markdown: `![Тестовое изображение](${url.origin}/demo-issue-image.svg)` };
  }
  if (section === 'repository' && iid === 'readme') return {
    file_name: 'README.md', content: 'Это тестовый проект. Откройте раздел **Задачи**, чтобы проверить GitHome.',
  };
  if (['pipelines', 'merge_requests'].includes(section)) return [];
  if (section !== 'issues') return null;

  if (!iid) {
    if (method === 'GET') return page(filterIssues(state, project, url.searchParams), url.searchParams, response);
    if (method === 'POST' && body.title?.trim()) return insertIssue(state, project, body);
    return null;
  }
  const issue = [...state.issues.values()].find((item) => item.project_id === project.id && item.iid === Number(iid));
  if (!issue) return null;
  if (!rest.length) {
    if (method === 'GET') return issue;
    if (method === 'PUT') return applyFields(issue, body);
    if (method === 'DELETE') { state.issues.delete(issue.id); return undefined; }
  }
  const [action] = rest;
  if (['related_merge_requests', 'closed_by'].includes(action) && method === 'GET') return [];
  if (method === 'POST') {
    if (action === 'subscribe' || action === 'unsubscribe') {
      issue.subscribed = action === 'subscribe';
      return issue;
    }
    if (action === 'todo') { state.todos.add(issue.id); return { id: issue.id, target: issue }; }
    if (['time_estimate', 'add_spent_time', 'reset_time_estimate', 'reset_spent_time'].includes(action)) {
      return updateTime(issue, action, body.duration);
    }
    if (action === 'move' || action === 'clone') {
      const destination = findProject(String(body.to_project_id));
      if (!destination || (action === 'move' && destination.id === project.id)) return null;
      const copy = insertIssue(state, destination, {}, issue);
      if (action === 'move' || body.with_notes) {
        copy.user_notes_count = issue.user_notes_count;
        state.notes.set(copy.id, structuredClone(state.notes.get(issue.id) ?? []));
      }
      if (action === 'move') state.issues.delete(issue.id);
      return copy;
    }
  }
  const result = activity(state, method, issue, rest, body);
  return method === 'GET' && Array.isArray(result) ? page(result, url.searchParams, response) : result;
}
