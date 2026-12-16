import assert from 'node:assert/strict';

// Call the returned assertion after the drawer reaches its destination.
export async function watchDrawerTransition(page, selector) {
  const trace = await page.evaluateHandle(selector => {
    const panel = document.querySelector(selector);
    const events = [];
    const controller = new AbortController();
    for (const type of ['transitionrun', 'transitioncancel', 'transitionend']) {
      panel.addEventListener(type, event => {
        if (event.target === panel && event.propertyName === 'transform') events.push(type);
      }, { signal: controller.signal });
    }
    return { controller, events };
  }, selector);
  return async () => {
    const events = await trace.evaluate(async ({ controller, events }) => {
      // A direction reset on transitionend can start a second, hidden slide.
      await new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(resolve)));
      controller.abort();
      return events;
    });
    await trace.dispose();
    assert.deepEqual(events, ['transitionrun', 'transitionend'], `Single slide for ${selector}`);
  };
}
