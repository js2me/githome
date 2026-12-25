import { createComponent } from 'solid-js';
import { renderToString } from 'solid-js/web';
import { describe, expect, it } from 'vitest';
import { PipelineStatus, pipelineStatusLabel } from './index';

describe('PipelineStatus', () => {
  it('shows a label and a full-size icon by default', () => {
    const html = renderToString(() =>
      createComponent(PipelineStatus, { status: 'success' }),
    );
    expect(html).toContain(`>${pipelineStatusLabel('success')}<`);
    expect(html).toContain('size-4');
    expect(html).not.toContain('role="img"');
    expect(html).not.toContain('animate-spin');
  });

  it.each([
    ['running', 'animate-spin'],
    ['canceling', 'animate-spin'],
    ['pending', '<circle'],
    ['manual', '<rect'],
    ['blocked', '<rect'],
    ['custom_status', '<svg'],
  ])('keeps an accessible compact icon for %s', (status, marker) => {
    const html = renderToString(() =>
      createComponent(PipelineStatus, {
        status,
        iconOnly: true,
        compact: true,
      }),
    );
    expect(html).toContain('role="img"');
    expect(html).toContain(`aria-label="${pipelineStatusLabel(status)}"`);
    expect(html).toContain('size-3.5');
    expect(html).toContain(marker);
  });
});
