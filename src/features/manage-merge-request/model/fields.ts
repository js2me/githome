import type { GitLabMergeRequestDC } from '@/shared/api/gitlab/data-contracts';
import type { MergeRequestFields } from '@/shared/api/gitlab/endpoints/merge-requests/management/actions';
import { LocalizedError } from '@/shared/lib/i18n/localized-error';
import { editorText } from './templates/description';

export function localDateTime(value?: string | null) {
  if (!value) return '';
  const date = new Date(value);
  if (!Number.isFinite(date.getTime())) return '';
  return new Date(date.getTime() - date.getTimezoneOffset() * 60000)
    .toISOString()
    .slice(0, 16);
}

export function formText(data: FormData, key: string) {
  return String(data.get(key) ?? '').trim();
}

export function requestFields(
  data: FormData,
  mr?: GitLabMergeRequestDC,
): MergeRequestFields {
  const fields: MergeRequestFields = {};
  const title = formText(data, 'title');
  const target = formText(data, 'target');
  if (!title || !target) throw new LocalizedError('mrManage.required');
  if (title !== mr?.title) fields.title = title;
  if (data.has('description')) {
    const description = String(data.get('description'));
    if (editorText(description) !== editorText(mr?.description ?? ''))
      fields.description = description;
  }
  if (
    mr?.lock_version != null &&
    (fields.title || fields.description !== undefined)
  )
    fields.lock_version = mr.lock_version;
  if (target !== mr?.target_branch) fields.target_branch = target;
  if (mr && mr.state !== 'opened') return fields;
  const after = formText(data, 'after');
  if (after !== localDateTime(mr?.merge_after))
    fields.merge_after = after ? new Date(after).toISOString() : null;
  if (data.has('squash') !== !!mr?.squash) fields.squash = data.has('squash');
  if (data.has('remove') !== !!mr?.force_remove_source_branch)
    fields.remove_source_branch = data.has('remove');
  if (
    data.has('collaboration') !== !!mr?.allow_collaboration &&
    (!mr || (mr.source_project_id && mr.source_project_id !== mr.project_id))
  )
    fields.allow_collaboration = data.has('collaboration');
  return fields;
}

export function newRequestFields(data: FormData, projectId: number) {
  const fields = requestFields(data);
  const source = formText(data, 'source');
  const target = formText(data, 'target');
  const targetId = Number(formText(data, 'targetProject')) || projectId;
  if (!source) throw new LocalizedError('mrManage.required');
  if (source === target && projectId === targetId)
    throw new LocalizedError('mrManage.sameBranch');
  const title = formText(data, 'title');
  return {
    ...fields,
    title:
      data.has('draft') && !/^draft:/i.test(title) ? `Draft: ${title}` : title,
    source_branch: source,
    target_branch: target,
    ...(projectId !== targetId ? { target_project_id: targetId } : {}),
  };
}

export function titleFromBranch(branch: string) {
  const name = branch.trim().split('/').pop() ?? '';
  const title = name
    .replace(/[_-]+/g, (separator, index) =>
      separator === '-' &&
      /^[A-Z][A-Z0-9]*$/.test(name.slice(0, index)) &&
      /^\d+/.test(name.slice(index + 1))
        ? '-'
        : ' ',
    )
    .trim();
  return (title.charAt(0).toUpperCase() + title.slice(1)).slice(0, 255);
}
