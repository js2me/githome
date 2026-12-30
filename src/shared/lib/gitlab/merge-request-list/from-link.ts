import { dateFields, positiveId, presence } from './advanced';

export function requestFiltersFromLink(params: URLSearchParams) {
  const repeated = (...names: string[]) =>
    names
      .flatMap((name) => [
        ...params.getAll(name),
        ...params.getAll(`${name}[]`),
      ])
      .join(',');
  const byId = (name: string) => {
    const value = params.get(name);
    return value && positiveId(value) ? `#${value}` : undefined;
  };
  const approvedIds = repeated('approved_by_ids');
  const approved =
    repeated('approved_by_usernames', 'approved_by_username') ||
    presence(approvedIds) ||
    approvedIds
      .split(',')
      .filter(positiveId)
      .map((id) => `#${id}`)
      .join(',');
  return {
    ...Object.fromEntries(dateFields.map((name) => [name, params.get(name)])),
    scope: params.get('scope'),
    search_in: params.get('in'),
    reviewer_id: params.get('reviewer_id'),
    assignee_id: params.get('assignee_id'),
    assignee: repeated('assignee_username'),
    approved_by: approved,
    approver_ids: repeated('approver_ids'),
    merge_user: params.get('merge_user_username') || byId('merge_user_id'),
    reaction: params.get('my_reaction_emoji'),
    environment: params.get('environment'),
    not_author: params.get('not[author_username]') || byId('not[author_id]'),
    not_reviewer:
      params.get('not[reviewer_username]') || byId('not[reviewer_id]'),
    not_assignee:
      repeated('not[assignee_username]') || byId('not[assignee_id]'),
    not_labels: repeated('not[labels]', 'not[label_name]'),
    not_milestone:
      params.get('not[milestone_title]') || params.get('not[milestone]'),
    not_reaction: params.get('not[my_reaction_emoji]'),
  };
}
