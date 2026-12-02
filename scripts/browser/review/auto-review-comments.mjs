export async function checkAutoReviewComments({
  page, check, mrUrl, change, otherChange, getReviewBody,
}) {
  const file = item =>
    `[id="diff-file-${encodeURIComponent(`${item.old_path}\0${item.new_path}`)}"]`;
  const card = file(change);
  const button = item => `${file(item)} [data-diff-review-toggle]`;
  const stack = '[data-diff-reviewed-stack]';
  const toggle = '[role="switch"][aria-label="Автоотметка просмотренных файлов"]';
  const waitForMark = (item, checked) => page.waitForSelector(
    `${button(item)}[aria-pressed="${checked}"]:not([aria-busy]):enabled`,
    { timeout: 5000 },
  );
  const waitForText = message => page.waitForFunction((selector, text) =>
    document.querySelector(selector)?.textContent.includes(text),
  { timeout: 5000 }, card, message);
  const clickText = (container, label) => page
    .locator(`${container} ::-p-xpath(.//button[normalize-space(.)="${label}"])`)
    .setTimeout(5000).click();
  const openReviewedFile = async () => {
    await page.waitForSelector(`${stack}:not([open])`);
    await page.click(`${stack} > summary`);
    await page.click(`${card} header button[aria-label="Развернуть файл"]`);
    await page.waitForSelector(`${card} .git-diff-body-scroll`, { visible: true });
  };
  const enableAutoReview = async () => {
    await page.click(`${toggle}[aria-checked="false"]`);
    await page.waitForSelector(`${toggle}[aria-checked="true"]`);
  };
  const markAndReload = async () => {
    await page.click(`${button(change)}[aria-pressed="false"]`);
    await waitForMark(change, true);
    await page.reload({ waitUntil: 'domcontentloaded' });
    await waitForMark(change, true);
    await enableAutoReview();
    await openReviewedFile();
  };
  const expectUnviewed = async label => {
    await waitForMark(change, false);
    const saved = getReviewBody();
    check(label, Boolean(saved?.includes(otherChange.new_path) &&
      !saved.includes(change.new_path) &&
      await page.$(`${card}:not([data-diff-in-reviewed-stack])`)));
  };
  const fileComment = 'Auto-review file comment';
  const lineComment = 'Auto-review line comment';
  const reply = async (message, answer) => {
    const thread = `${card} ::-p-xpath(.//div[contains(@class,"git-diff-discussion")][.//p[normalize-space(.)="${message}"]])`;
    const editor = `${thread} textarea[placeholder="Напишите ответ в тред..."]`;
    await clickText(thread, 'Ответить');
    const textarea = await page.waitForSelector(editor, { visible: true });
    const domWrites = await textarea.evaluateHandle(element => {
      const counter = { writes: 0, stop: () => {} };
      const observer = new MutationObserver(records => { counter.writes += records.length; });
      // A controlled textarea rewrites its default text on every keystroke.
      // Native typing only changes the value and doesn't touch the text node.
      observer.observe(element, { childList: true, characterData: true, subtree: true });
      counter.stop = () => {
        counter.writes += observer.takeRecords().length;
        observer.disconnect();
        return counter.writes;
      };
      return counter;
    });
    let writes;
    try {
      await textarea.type(' ');
      const submit = await page.$(`${thread} ::-p-xpath(.//button[@disabled and normalize-space(.)="Ответить"])`);
      check('whitespace alone cannot be submitted as a reply', Boolean(submit));
      await submit?.dispose();
      await textarea.press('Backspace');
      await textarea.type(answer);
    } finally {
      writes = await domWrites.evaluate(counter => counter.stop());
      await domWrites.dispose();
    }
    check(`typing a reply leaves the textarea's default text untouched (${message})`, writes === 0,
      `${writes} DOM writes`);
    if (message === fileComment) {
      await clickText(thread, 'Свернуть тред');
      await page.locator(`${card} .git-diff-thread-avatar-button[aria-label^="Развернуть тред"]`)
        .setTimeout(5000).click();
      check('collapsing a file thread keeps its reply draft', await page.$eval(editor, element => element.value) === answer);
    }
    await clickText(thread, 'Ответить');
    await waitForText(answer);
  };

  await page.bringToFront();
  await page.goto(mrUrl, { waitUntil: 'domcontentloaded' });
  await waitForMark(change, false);
  await waitForMark(otherChange, false);
  await page.evaluate((first, second) => {
    document.querySelector(first).click();
    document.querySelector(second).click();
  }, button(change), button(otherChange));
  await waitForMark(change, true);
  await waitForMark(otherChange, true);
  await enableAutoReview();
  await openReviewedFile();

  await clickText(`${card} header`, 'Комментарий к файлу');
  await page.type(`${card} [data-review-draft="file"] textarea`, fileComment);
  await clickText(`${card} [data-review-draft="file"]`, 'Отправить');
  await waitForText(fileComment);
  await expectUnviewed('posting a file comment removes only that file from the viewed stack and saved note');
  await page.evaluate(() =>
    window.scrollTo({ top: document.documentElement.scrollHeight, behavior: 'instant' }));
  const changedRowsVisible = await page.$eval(card, element => {
    const top = Math.max(
      parseFloat(getComputedStyle(element).scrollMarginTop) || 0,
      element.querySelector('header').getBoundingClientRect().bottom,
    );
    const rows = [...element.querySelectorAll('[data-diff-review-unit]')];
    return rows.length > 0 && rows.every(row => {
      const rect = row.getBoundingClientRect();
      return rect.top >= top && rect.bottom <= innerHeight;
    });
  });
  await new Promise(resolve => setTimeout(resolve, 2500));
  check('auto-review does not immediately restore a viewed mark after a comment',
    changedRowsVisible &&
    await page.$eval(button(change), element => element.getAttribute('aria-pressed') === 'false') &&
    !getReviewBody()?.includes(change.new_path));

  await markAndReload();
  await reply(fileComment, 'Reply to the auto-review file comment');
  await expectUnviewed('a successful reply to a file-level thread clears the viewed mark');

  await markAndReload();
  await page.$eval(`${card} button[title="Оставить комментарий"]`, element => element.click());
  const lineForm = `${card} [data-review-draft="line"]`;
  await page.type(`${lineForm} textarea`, lineComment);
  await clickText(lineForm, 'Комментировать');
  await waitForText(lineComment);
  await expectUnviewed('posting an inline comment clears the viewed mark');

  await markAndReload();
  await reply(lineComment, 'Reply to the auto-review line comment');
  await expectUnviewed('a successful reply to an inline thread clears the viewed mark');

  await markAndReload();
  await page.locator('.mr-overview-segments button::-p-text(Обсуждение)').setTimeout(5000).click();
  const overviewThread = `.mr-overview-content ::-p-xpath(.//article[contains(@class,"mr-discussion-thread")][.//p[normalize-space(.)="${lineComment}"]])`;
  const overviewReply = 'Reply to the line comment from the discussion tab';
  const overviewEditor = await page.waitForSelector(`${overviewThread} .mr-discussion-reply-form textarea`,
    { visible: true, timeout: 5000 });
  await overviewEditor.type(overviewReply);
  await clickText(`${overviewThread} .mr-discussion-reply-form`, 'Ответить');
  await page.waitForFunction(text =>
    document.querySelector('.mr-overview-content')?.textContent.includes(text),
  { timeout: 5000 }, overviewReply);
  await expectUnviewed('replying to a file thread from the discussion tab also clears its viewed mark');
}
