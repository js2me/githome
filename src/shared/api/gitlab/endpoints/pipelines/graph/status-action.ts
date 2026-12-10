import type { GitLabJobActionDC } from '../../../data-contracts';

export interface StatusActionNode {
  path?: string | null;
  icon?: string | null;
  method?: string | null;
  confirmationMessage?: string | null;
}

export const actionTypes: readonly GitLabJobActionDC[] = [
  'play',
  'retry',
  'cancel',
  'unschedule',
];

export const statusAction = (action?: StatusActionNode | null) => {
  if (!action || (action.method && action.method.toLowerCase() !== 'post'))
    return null;
  const pathAction = action.path?.match(
    /\/(play|retry|cancel|unschedule|play_manual)(?:\.json)?(?:[?#].*)?$/,
  )?.[1];
  if (pathAction === 'play_manual') return 'play';
  if (action.path && !pathAction) return null;
  const value = pathAction ?? action.icon;
  if (value === 'stop') return 'play';
  if (value === 'time-out') return 'unschedule';
  return actionTypes.find((type) => type === value) ?? null;
};
