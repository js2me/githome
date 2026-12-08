export async function checkFileFind({ page, base, check, filePath }) {
  const { identifier } = await page.evaluateOnNewDocument(() => {
    window.githomeAi = {};
  });
  const input = 'main input[aria-label="Найти в файле"]';
  const output = 'main article output';
  const composer = '[data-ai-diff-thread] textarea';
  const waitForCount = text => page.waitForFunction(
    (selector, text) => document.querySelector(selector)?.textContent === text,
    { timeout: 5000 }, output, text,
  );

  try {
    await page.goto(`${base}/repository/1/files?${new URLSearchParams({ file: filePath })}`, { waitUntil: 'domcontentloaded' });
    await page.waitForSelector('[data-source-line-code="1"] span');
    await page.click('main button[aria-label="Найти в файле"]');
    await page.waitForFunction(selector => document.activeElement === document.querySelector(selector), {}, input);
    check('An open file search isolates source painting from the rest of the page',
      await page.$eval('.repository-file-content', content => getComputedStyle(content).willChange === 'transform'));

    await page.type(input, 't');
    await page.waitForFunction(selector => document.querySelector(selector)?.textContent.startsWith('1/'), {}, output);
    const activeMatch = await page.$eval(input, field => {
      const scrollBy = window.scrollBy;
      let scrolls = 0;
      window.scrollBy = (...args) => {
        scrolls++;
        scrollBy.apply(window, args);
      };
      try {
        field.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', bubbles: true }));
        return {
          scrolls,
          line: [...CSS.highlights.get('githome-file-find-current')][0]
            .startContainer.parentElement.closest('[data-source-line-code]')?.dataset.sourceLineCode,
        };
      } finally {
        window.scrollBy = scrollBy;
      }
    });
    check('Moving between visible file matches does not request a page scroll',
      activeMatch.line === '1' && activeMatch.scrolls === 0, JSON.stringify(activeMatch));

    await page.locator(input).fill('');
    await page.type(input, 'platform.set');
    await waitForCount('1/2');
    await page.keyboard.press('Enter');
    await waitForCount('2/2');
    const highlight = await page.evaluateHandle(() => CSS.highlights.get('githome-file-find'));

    try {
      await page.$eval('[data-source-ai-line="1"]', button => button.click());
      const question = 'Какие бакеты использует platform.set?';
      await page.locator(composer).fill('');
      await page.type(composer, question);
      const value = await page.$eval(composer, textarea => textarea.value);
      const count = await page.$eval(output, el => el.textContent);
      const sameHighlight = await page.evaluate(highlight =>
        CSS.highlights.get('githome-file-find') === highlight, highlight);
      const unchanged = value === question && count === '2/2' && sameHighlight;
      check('Typing in a Codex thread leaves the selected source match and highlights intact', unchanged,
        unchanged ? '' : `draft=${JSON.stringify(value)}, match=${count}, same highlight=${sameHighlight}`);
    } finally {
      await highlight.dispose();
    }

    await page.locator(input).fill('source line');
    await page.keyboard.press('Enter');
    await waitForCount('2/100');
    check('File search navigates with Enter before a pending query settles', true);

    await page.locator(input).fill('zz');
    await page.$eval('[data-source-line-code="2"]', code => code.append('zz '.repeat(2501)));
    await waitForCount('1/2501');
    await page.keyboard.down('Shift');
    await page.keyboard.press('Enter');
    await page.keyboard.up('Shift');
    await waitForCount('2501/2501');
    check('File search counts and navigates all matches while bounding the painted ranges',
      await page.evaluate(() =>
        CSS.highlights.get('githome-file-find').size <= 128 &&
        [...CSS.highlights.get('githome-file-find-current')][0].toString() === 'zz'));

    await page.keyboard.press('Escape');
    check('File search clears highlights on Escape',
      !await page.$(input) && await page.evaluate(() => !CSS.highlights.has('githome-file-find')));
    check('Closing file search releases the separate paint layer',
      await page.$eval('.repository-file-content', content => getComputedStyle(content).willChange === 'auto'));
  } catch (error) {
    check('File search with an inline Codex thread', false, String(error));
  } finally {
    await page.removeScriptToEvaluateOnNewDocument(identifier);
  }
}
