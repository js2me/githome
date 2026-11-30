import { makeNote, people } from './issues-fixtures.mjs';
import { findProject } from './issues-state.mjs';

export function activity(state, method, issue, [section, key, notes, noteId], input) {
  const threads = state.notes.get(issue.id) ?? [];
  const patchThreads = () => {
    state.notes.set(issue.id, threads);
    issue.user_notes_count = threads.flatMap((thread) => thread.notes).length;
  };
  if (section === 'notes' || section === 'discussions') {
    const items = threads.flatMap((thread) => thread.notes);
    const thread = section === 'discussions' ? threads.find(({ id }) => id === key) : null;
    const id = Number(section === 'notes' ? key : noteId);
    if (method === 'GET') return section === 'notes' ? items : threads;
    if (method === 'POST') {
      if (!input.body?.trim()) return null;
      const note = makeNote(++state.serial, input.body);
      if (thread && notes === 'notes') thread.notes.push(note);
      else threads.push({ id: `thread-${note.id}`, individual_note: section === 'notes', notes: [note] });
      patchThreads();
      return thread || section === 'notes' ? note : threads.at(-1);
    }
    const note = (thread?.notes ?? items).find((item) => item.id === id);
    if (!note || note.author.id !== people[0].id) return null;
    if (method === 'PUT') { note.body = input.body; return note; }
    if (method === 'DELETE') {
      const owner = threads.find((entry) => entry.notes.includes(note));
      owner.notes = owner.notes.filter((item) => item !== note);
      if (!owner.notes.length) threads.splice(threads.indexOf(owner), 1);
      patchThreads();
      return undefined;
    }
  }
  if (section === 'award_emoji') {
    const awards = state.awards.get(issue.id) ?? [];
    if (method === 'GET') return awards;
    if (method === 'POST') {
      const award = { id: ++state.serial, name: input.name, user: people[0] };
      state.awards.set(issue.id, [...awards, award]);
      return award;
    }
    if (method === 'DELETE') {
      state.awards.set(issue.id, awards.filter(({ id }) => id !== Number(key)));
      return undefined;
    }
  }
  if (section === 'links') {
    if (method === 'GET') return [...state.links.entries()].flatMap(([id, link]) => {
      const source = link.source === issue.id;
      if (!source && link.target !== issue.id) return [];
      const other = state.issues.get(source ? link.target : link.source);
      if (!other) return [];
      const type = source || link.type === 'relates_to'
        ? link.type : link.type === 'blocks' ? 'is_blocked_by' : 'blocks';
      return [{ ...other, issue_link_id: id, link_type: type }];
    });
    if (method === 'POST') {
      const project = findProject(String(input.target_project_id));
      const other = [...state.issues.values()].find((item) => item.project_id === project?.id && item.iid === Number(input.target_issue_iid));
      if (!other || other.id === issue.id) return null;
      state.links.set(++state.serial, { source: issue.id, target: other.id, type: input.link_type });
      return { source_issue: issue, target_issue: other };
    }
    if (method === 'DELETE') { state.links.delete(Number(key)); return undefined; }
  }
  return null;
}

export function updateTime(issue, action, duration = '') {
  const stats = issue.time_stats;
  const seconds = [...duration.matchAll(/(\d+)\s*([wdhms])/g)].reduce(
    (total, [, n, unit]) => total + Number(n) * { w: 144000, d: 28800, h: 3600, m: 60, s: 1 }[unit], 0,
  );
  if (!seconds && !action.startsWith('reset')) return null;
  if (action === 'time_estimate') stats.time_estimate = seconds;
  if (action === 'reset_time_estimate') stats.time_estimate = 0;
  if (action === 'add_spent_time') stats.total_time_spent += seconds;
  if (action === 'reset_spent_time') stats.total_time_spent = 0;
  for (const [field, human] of [['time_estimate','human_time_estimate'], ['total_time_spent','human_total_time_spent']]) {
    const minutes = Math.round(stats[field] / 60);
    stats[human] = minutes ? `${Math.floor(minutes / 60)}h ${minutes % 60}m` : null;
  }
  return stats;
}
