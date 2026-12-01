export async function checkHistoryGestures({ browser, base, check }) {
  const page = await browser.newPage();
  const preview = '.history-gesture-indicator';
  try {
    await page.evaluateOnNewDocument(() => {
      window.githomeDesktop = { platform: 'darwin' };
    });
    await page.setViewport({ width: 1100, height: 690 });
    await page.goto(base, { waitUntil: 'domcontentloaded' });
    await page.waitForSelector('.workbench-header');
    await page.evaluate(() => {
      history.pushState({ idx: 1, key: 'gesture-fixture', usr: null }, '', '?trackpad=next');
    });
    await page.mouse.move(1020, 570);

    await page.mouse.wheel({ deltaX: -24 });
    const back = await page.waitForSelector(
      preview + '[data-direction="back"][data-committed="false"]', { timeout: 1500 },
    );
    check('desktop trackpad shows the back arrow on the left before navigating',
      await back.evaluate(el => el.getBoundingClientRect().left < 30 && location.search === '?trackpad=next'));
    await page.mouse.wheel({ deltaX: 24 });
    await page.waitForSelector(preview, { hidden: true, timeout: 1500 });
    check('reversing the partial trackpad gesture keeps the current page', new URL(page.url()).search === '?trackpad=next');

    await new Promise(resolve => setTimeout(resolve, 200));
    for (let i = 0; i < 3; i++) await page.mouse.wheel({ deltaX: -35 });
    await page.waitForFunction(() => !location.search, { timeout: 2000 });
    await page.waitForSelector(preview, { hidden: true, timeout: 1500 });
    await page.mouse.wheel({ deltaX: 24 });
    const forward = await page.waitForSelector(
      preview + '[data-direction="forward"][data-committed="false"]', { timeout: 1500 },
    );
    check('desktop trackpad shows the forward arrow on the right before navigating',
      await forward.evaluate(el => innerWidth - el.getBoundingClientRect().right < 30 && !location.search));
    await page.mouse.wheel({ deltaX: 36 });
    await page.mouse.wheel({ deltaX: 36 });
    await page.waitForFunction(() => location.search === '?trackpad=next', { timeout: 2000 });
    await page.waitForSelector(preview, { hidden: true, timeout: 1500 });
    check('completed trackpad gestures navigate back and forward', true);
  } finally {
    await page.close();
  }
}
