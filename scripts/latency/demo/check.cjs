const assert = require('node:assert/strict');
const { mkdir, writeFile } = require('node:fs/promises');
const { setTimeout: pause } = require('node:timers/promises');

module.exports = async (win, count, variant) => {
  const evaluate = (script) => win.webContents.executeJavaScript(script);
  const waitFor = async (script) => {
    const deadline = Date.now() + 24_000;
    while (!(await evaluate(script))) {
      if (Date.now() > deadline) throw Error(`Timed out waiting for ${script}`);
      await pause(100);
    }
  };
  await waitFor('!!document.querySelector(".git-diff-code .git-diff-token")');
  await waitFor(
    `document.querySelectorAll(".git-diff > article").length === ${count}`,
  );
  await pause(600);
  const image = await win.webContents.capturePage();
  await mkdir('release/latency/demo', { recursive: true });
  await writeFile(
    `release/latency/demo/${variant}-${count}.png`,
    image.toPNG(),
  );

  await evaluate(`[...document.querySelectorAll('.mr-overview-segments button')]
    .find(button => /чат|chat/i.test(button.innerText)).click()`);
  const field = "document.querySelector('[data-ai-mr-chat] textarea')";
  await waitFor(`!!${field}`);
  await evaluate(`${field}.focus()`);
  await win.webContents.insertText('Скорость ввода');
  assert.equal(await evaluate(`${field}.value`), 'Скорость ввода');

  if (count === 30) {
    for (const type of ['keyDown', 'keyUp'])
      win.webContents.sendInputEvent({
        type,
        keyCode: 'F',
        modifiers: ['control'],
      });
    await waitFor("document.activeElement.matches('.git-diff-find-bar input')");
    await win.webContents.insertText('const line11');
    await waitFor(
      "document.querySelector('.git-diff-find-status')?.innerText.trim() === '1 / 22'",
    );
    await waitFor(
      "document.querySelector('.git-diff-search-mark--active')?.textContent === 'const line11'",
    );
  }
  const blocked = await evaluate(
    "fetch('https://discussion.gitlab.test/').then(() => false, () => true)",
  );
  assert.equal(blocked, true);
  console.log('Demo passed', variant, count);
};
