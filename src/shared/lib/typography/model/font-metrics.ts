import { action, observable, reaction } from '@xmob/core';
import { getCodeFont } from './code-font';

export const fontMetricsRevision = observable.box(0);

export const connectTypography = ({ documentElement, fonts }: Document) => {
  const invalidate = action(() => {
    fontMetricsRevision.set(fontMetricsRevision.get() + 1);
  });

  fonts.addEventListener('loadingdone', invalidate);
  const stop = reaction(
    () => getCodeFont().family,
    (family) => {
      documentElement.style.setProperty(
        '--code-font-family',
        JSON.stringify(family),
      );
      invalidate();
    },
    { fireImmediately: true },
  );

  return () => {
    stop();
    fonts.removeEventListener('loadingdone', invalidate);
  };
};

export const readFontFamilies = () => {
  const style =
    typeof document === 'undefined'
      ? undefined
      : getComputedStyle(document.documentElement);
  return {
    sans: style?.getPropertyValue('--font-sans').trim() || 'sans-serif',
    mono: style?.getPropertyValue('--font-mono').trim() || 'monospace',
  };
};
