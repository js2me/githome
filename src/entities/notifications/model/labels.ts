import { t } from '@/shared/lib/i18n';
import { mergeEvents, reviewEvents } from './subscription';

export function notificationLabels(): Record<string, string> {
  const labels: Record<string, string> = {
    success: t('pipelines.passed'),
    failed: t('pipelines.failed'),
    canceled: t('pipelines.canceled'),
    created: t('pipelines.created'),
    scheduled: t('pipelines.scheduled'),
    running: t('pipelines.running'),
    manual: t('pipelines.manual'),
    blocked: t('pipelines.blocked'),
    pending: t('pipelines.pending'),
    skipped: t('pipelines.skipped'),
    canceling: t('pipelines.canceling'),
    preparing: t('pipelines.preparing'),
    waiting_for_resource: t('pipelines.waitingForResources'),
    waiting_for_callback: t('pipelines.waitingForCallback'),
    channel: t('notifications.title'),
    fast: t('notifications.fast'),
    stop: t('notifications.stop'),
    fastDescription: t('notifications.fastDescription'),
  };
  for (const event of [...mergeEvents, ...reviewEvents])
    labels[event] = t(`notifications.${event}`);
  return labels;
}
