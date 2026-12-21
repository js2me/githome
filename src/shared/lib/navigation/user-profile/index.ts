import { accountQuery } from '../account-location';

const userProfileBase = '/users';
export const USER_PROFILE_PATH = `${userProfileBase}/:userRef`;
export const USER_ANALYTICS_PATH = `${USER_PROFILE_PATH}/analytics`;

type UserIdentity = { id?: number; username?: string | null };

export function parseUserReference(value?: string) {
  if (!value) return;
  if (/^[1-9]\d*$/.test(value) && Number.isSafeInteger(Number(value)))
    return { id: Number(value) };
  if (/^@[\w.-]+$/.test(value) && value !== '@.' && value !== '@..')
    return { username: value.slice(1) };
}

export function userReference(user?: UserIdentity | null) {
  if (user?.id && Number.isSafeInteger(user.id) && user.id > 0)
    return String(user.id);
  const username = user?.username?.trim();
  if (username && parseUserReference(`@${username}`)) return `@${username}`;
}

export function userProfileHref(
  connectionId?: string,
  user?: UserIdentity | null,
) {
  const ref = userReference(user);
  if (connectionId && ref)
    return `${userProfileBase}/${ref}?${new URLSearchParams(accountQuery(connectionId))}`;
}

export function userAnalyticsHref(
  connectionId?: string,
  user?: UserIdentity | null,
) {
  const ref = userReference(user);
  if (connectionId && ref)
    return `${userProfileBase}/${ref}/analytics?${new URLSearchParams(accountQuery(connectionId))}`;
}
