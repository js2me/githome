(async () => {
  const report = (data) =>
    fetch('/measure', { method: 'POST', body: JSON.stringify(data) });
  const errors = [];
  const nativeFetch = window.fetch;
  window.fetch = (input, options) => {
    const url = new URL(
      input instanceof Request ? input.url : input,
      location.href,
    );
    if (url.host === mockHost)
      return nativeFetch(
        `/git-proxy/${mockHost}${url.pathname}${url.search}`,
        options,
      );
    if (url.origin !== location.origin)
      throw Error(`External request: ${url.host}`);
    return nativeFetch(input, options);
  };
  window.addEventListener('error', (e) => errors.push(e.message));
  window.addEventListener('unhandledrejection', (e) =>
    errors.push(String(e.reason)),
  );
  const frame = () => new Promise(requestAnimationFrame);
  const visibleCode = (code) => {
    if (!code?.textContent) return false;
    const { left, width, top, height } = code.getBoundingClientRect();
    return (
      width > 0 &&
      height > 0 &&
      code.contains(
        document.elementFromPoint(left + width / 2, top + height / 2),
      )
    );
  };
  const wait = async (selector) => {
    const start = performance.now();
    while (!document.querySelector(selector)) {
      if (performance.now() - start > 15000) throw Error(selector);
      await frame();
    }
    return document.querySelector(selector);
  };
  try {
    const row = '.changes-file-tree__nav [data-changes-file-id]';
    await wait(row);
    await wait('.git-diff-code code');
    await frame();
    const metrics = {
      openMs: performance.now(),
      width: innerWidth,
      height: innerHeight,
    };
    await report({ ready: true });
    if (scenario === '255') {
      await new Promise((resolve) => setTimeout(resolve, 7500));
    } else if (scenario === '1000') {
      await new Promise((resolve) => setTimeout(resolve, 1200));
    } else if (scenario === '5000') {
      const input = await wait('.changes-file-tree__search-input');
      const start = performance.now();
      Object.getOwnPropertyDescriptor(
        HTMLInputElement.prototype,
        'value',
      ).set.call(input, 'file-4999.ts');
      input.dispatchEvent(new Event('input', { bubbles: true }));
      const match = await wait(`${row}[title$="/file-4999.ts"]`);
      const target =
        '#' +
        CSS.escape(`diff-file-${match.dataset.changesFileId}`) +
        ' .git-diff-code code';
      match.click();
      await wait(target);
      // Virtualized rows can mount well before the viewport reaches the file.
      // Check the target itself, including occlusion by sticky headers.
      // Layout corrections can also push a briefly visible row away again.
      // Record the start of the last uninterrupted visible interval.
      metrics.jumpMs = null;
      do {
        await frame();
        const elapsed = performance.now() - start;
        metrics.mountedMs ??= elapsed;
        if (visibleCode(document.querySelector(target)))
          metrics.jumpMs ??= elapsed;
        else metrics.jumpMs = null;
      } while (performance.now() - start - metrics.mountedMs < 5000);
    } else if (scenario === 'lines') {
      await wait('.git-diff-token');
      metrics.highlightMs = performance.now();
      const card = await wait('.git-diff > article');
      window.scrollBy({
        top: card.getBoundingClientRect().top + card.offsetHeight * 0.1,
        behavior: 'instant',
      });
      await frame();
      let last = await frame();
      const intervals = [];
      metrics.blank = 0;
      for (let i = 0; i < 60; i++) {
        window.scrollBy({ top: 480, behavior: 'instant' });
        const now = await frame();
        intervals.push(now - last);
        last = now;
        const rect = card.getBoundingClientRect();
        if (
          ![0, -24, 24].some((dy) =>
            document
              .elementFromPoint(
                rect.left + rect.width / 2,
                innerHeight / 2 + dy,
              )
              ?.closest('.git-diff-code'),
          )
        )
          metrics.blank++;
      }
      metrics.frame95Ms = intervals.sort((a, b) => a - b)[56];
      metrics.scrollMs = intervals.reduce((a, b) => a + b);
      metrics.scrollY = scrollY;
    }
    await report({ metrics, errors });
  } catch (e) {
    await report({
      failure: String(e),
      errors,
      body: document.body.innerText.slice(0, 500),
    });
  }
})();
