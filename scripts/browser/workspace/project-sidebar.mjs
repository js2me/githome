import assert from 'node:assert/strict';

export async function assertProjectSidebar(page, position) {
  await page.waitForSelector('.workbench-sidebar', { visible: true });
  const layout = await page.$eval('.workbench-sidebar', sidebar => {
    const bounds = sidebar.getBoundingClientRect();
    const main = document.querySelector('.workbench-main').getBoundingClientRect();
    const style = getComputedStyle(sidebar);
    return {
      left: bounds.right === main.left && bounds.top === main.top,
      right: bounds.left === main.right && bounds.top === main.top,
      top: bounds.bottom === main.top && bounds.width === main.width,
      leftBorder: parseFloat(style.borderLeftWidth) > 0,
      rightBorder: parseFloat(style.borderRightWidth) > 0,
      fits: document.documentElement.scrollWidth <= innerWidth,
    };
  });
  assert.deepEqual(layout, {
    left: position === 'left',
    right: position === 'right',
    top: position === 'top',
    leftBorder: position === 'right',
    rightBorder: position === 'left',
    fits: true,
  });
}
