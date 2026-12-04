async function typeWithoutRewritingDefault(page, selector, text, assertState) {
  const textarea = await page.waitForSelector(selector, { visible: true, timeout: 5000 });
  const mutations = await textarea.evaluateHandle(element => {
    // Native typing changes the textarea's value without touching its text node.
    let writes = 0;
    const observer = new MutationObserver(records => { writes += records.length; });
    observer.observe(element, { childList: true, characterData: true, subtree: true });
    return () => {
      writes += observer.takeRecords().length;
      observer.disconnect();
      return writes;
    };
  });
  let writes;
  try {
    await textarea.type(' ');
    await assertState(true);
    await textarea.press('Backspace');
    await textarea.type(text);
    await assertState(false);
  } finally {
    writes = await mutations.evaluate(stop => stop());
    await mutations.dispose();
    await textarea.dispose();
  }
  return writes;
}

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
  const typeComment = async (label, container, textarea, buttonLabel, text) => {
    const submit = `${container} ::-p-xpath(.//button[normalize-space(.)="${buttonLabel}"])`;
    const writes = await typeWithoutRewritingDefault(page, textarea, text, async disabled => {
      const button = await page.$(submit);
      const actual = await button?.evaluate(element => element.disabled);
      await button?.dispose();
      check(`submit button state while typing (${label}, disabled=${disabled})`, actual === disabled);
    });
    check(`typing leaves the textarea's default text untouched (${label})`, writes === 0,
      `${writes} DOM writes`);
  };
  const reply = async (message, answer) => {
    const thread = `${card} ::-p-xpath(.//div[contains(@class,"git-diff-discussion")][.//p[normalize-space(.)="${message}"]])`;
    const editor = `${thread} textarea[placeholder="Напишите ответ в тред..."]`;
    await clickText(thread, 'Ответить');
    await typeComment(`reply to ${message}`, thread, editor, 'Ответить', answer);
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
  const fileForm = `${card} [data-review-draft="file"]`;
  await typeComment('file comment', fileForm, `${fileForm} textarea`, 'Отправить', fileComment);
  await clickText(fileForm, 'Отправить');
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
  const lineButton = `${card} button[title="Оставить комментарий"]`;
  await page.$eval(lineButton, element => element.click());
  const lineForm = `${card} [data-review-draft="line"]`;
  const lineEditor = `${lineForm} textarea`;
  await page.type(lineEditor, 'Discard this draft');
  await page.$eval(lineButton, element =>
    element.dispatchEvent(new MouseEvent('click', { bubbles: true, shiftKey: true })));
  await page.waitForFunction(selector => document.querySelector(selector)?.value === '',
    { timeout: 5000 }, lineEditor);
  check('reselecting the same line resets its editor', true);
  await typeComment('line comment', lineForm, lineEditor, 'Комментировать', lineComment);
  await page.keyboard.down('Control');
  try {
    await page.keyboard.press('Enter');
  } finally {
    await page.keyboard.up('Control');
  }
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

  const settings = 'dialog[aria-labelledby="settings-title"][open]';
  const reviewSection = 'section[aria-labelledby="settings-review"]';
  const textInput = `${reviewSection} input[placeholder="Доп. сообщение (необязательно)"]`;
  const openReviewSettings = async () => {
    await page.click('.workbench-header button[aria-label="Настройки"]');
    await clickText(`${settings} nav`, 'Ревью');
    await page.waitForSelector(textInput, { visible: true, timeout: 5000 });
  };
  const chooseEmoji = async emoji => {
    await page.click(`${reviewSection} button[aria-haspopup="dialog"]`);
    await clickText(`${reviewSection} [role="dialog"]`, emoji);
  };
  const customMessage = '✅ Проверяю изменения';
  await openReviewSettings();
  await chooseEmoji('✅');
  await page.locator(textInput).fill('Проверяю изменения');
  await page.click(`${settings} button[aria-label="Закрыть настройки"]`);
  await page.click(`${button(change)}[aria-pressed="false"]`);
  await waitForMark(change, true);
  check('custom review message is written above the existing review metadata',
    Boolean(getReviewBody()?.startsWith(`${customMessage}\n\n<!-- githome-reviewed-files:v1`) &&
      getReviewBody()?.includes(otherChange.new_path)));

  await page.reload({ waitUntil: 'domcontentloaded' });
  await waitForMark(change, true);
  await openReviewSettings();
  check('review message settings survive reload', await page.$eval(textInput, input =>
    input.value === 'Проверяю изменения' &&
    input.closest('fieldset').querySelector('button[aria-haspopup="dialog"]').textContent === '✅'));
  await chooseEmoji('👀');
  await page.locator(textInput).fill('');
  await page.click(`${settings} button[aria-label="Закрыть настройки"]`);
}
