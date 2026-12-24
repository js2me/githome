export const measureDiffScroll = async (page, ids, { step = 480, jump = true } = {}) => {
  const before = await page.metrics();
  const result = await page.evaluate(async ({ ids, step, jump }) => {
    const frame = () => new Promise(requestAnimationFrame);
    const cards = ids.map((id) => document.getElementById(id));
    const first = cards[0];
    const hasCodeNearCenter = (card) => {
      const { left, width } = card.getBoundingClientRect();
      // Don't count a single subpixel seam between adjacent rows as a blank frame.
      return [0, -31, 31].some((dy) => {
        const hit = document.elementFromPoint(left + width / 2, innerHeight / 2 + dy);
        return card.contains(hit) && Boolean(hit?.closest('.git-diff-code'));
      });
    };
    const scrollInto = (card, offset) => {
      const { top, height } = card.getBoundingClientRect();
      window.scrollBy({
        top: top + height * offset - innerHeight / 2,
        behavior: 'instant',
      });
    };

    scrollInto(first, 0.1);
    await frame();
    await frame();
    let previous = await frame();
    const container = first.querySelector('.git-diff-virtual-rows');
    let rowUpdates = 0;
    const observer = new MutationObserver(() => { rowUpdates++; });
    observer.observe(container, { childList: true });
    const samples = [];
    let blankFrames = 0;
    for (let index = 0; index < 60; index++) {
      window.scrollBy({ top: step, behavior: 'instant' });
      const now = await frame();
      samples.push(now - previous);
      previous = now;
      if (!hasCodeNearCenter(first)) blankFrames++;
    }

    observer.disconnect();

    let maxJumpFrames = 0;
    let jumpsShowingCode = 0;
    for (const card of jump ? cards.slice(1) : []) {
      scrollInto(card, 0.5);
      for (let frames = 1; frames <= 10; frames++) {
        await frame();
        const visible = hasCodeNearCenter(card);
        if (visible || frames === 10) {
          maxJumpFrames = Math.max(maxJumpFrames, frames);
          if (visible) jumpsShowingCode++;
          break;
        }
      }
    }
    samples.sort((a, b) => a - b);
    return {
      blankFrames,
      framesOver25Ms: samples.filter((ms) => ms > 25).length,
      rowUpdates,
      frameMsP95: samples[Math.ceil(samples.length * 0.95) - 1],
      maxFrameMs: samples.at(-1),
      jumpsShowingCode,
      maxJumpFrames,
    };
  }, { ids, step, jump });
  const after = await page.metrics();
  return {
    ...result,
    layouts: after.LayoutCount - before.LayoutCount,
    layoutMs: (after.LayoutDuration - before.LayoutDuration) * 1000,
    scriptMs: (after.ScriptDuration - before.ScriptDuration) * 1000,
  };
};
