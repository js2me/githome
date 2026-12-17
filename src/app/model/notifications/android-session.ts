import {
  messageFor,
  poll,
  withoutApproval,
} from '@/entities/notifications/model/monitor/poll';
import type { Subscription } from '@/entities/notifications/model/subscription';

// The Android service loads this bundled code with safe standard objects only.
// The host owns HTTP, cancellation and credentials. All input is JSON data.
export function session(settings: string, snapshot: string, labels: string) {
  const subscription: Subscription = JSON.parse(settings);
  const names = JSON.parse(labels);
  const reader = poll(subscription, JSON.parse(snapshot));
  return (response?: string) => {
    const result = response ? reader.next(JSON.parse(response)) : reader.next();
    if (!result.done) return result.value;
    return JSON.stringify({
      snapshot: result.value.snapshot,
      messages: result.value.changes.map((change) => {
        const message = messageFor(subscription, change, names);
        if (change.approvalExpiresAt === undefined) return message;
        const other = withoutApproval(change);
        return {
          ...message,
          approvalExpiresAt: change.approvalExpiresAt,
          bodyWithoutApproval: other
            ? messageFor(subscription, other, names).body
            : undefined,
        };
      }),
    });
  };
}
