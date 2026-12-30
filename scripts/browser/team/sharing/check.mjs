import assert from 'node:assert/strict';
import puppeteer from 'puppeteer-core';
import { useTeamFixture } from './fixture.mjs';

const browser = await puppeteer.launch({
  executablePath: process.env.CHROME_PATH ?? '/usr/bin/google-chrome',
  args:['--no-sandbox','--disable-dev-shm-usage','--renderer-process-limit=2'],
});
const base = process.env.BASE ?? 'http://localhost:1420';
const page = await browser.newPage();
page.setDefaultTimeout(10000);
const errors = [];
page.on('pageerror', error => {errors.push(error.stack);console.error(error.stack);});
const click = selector => page.locator(selector).click();
const visible = selector => page.waitForSelector(selector,{visible:true});
const gone = selector => page.waitForSelector(selector,{hidden:true});
const read = selector => page.$eval(selector, node => node.innerText);
const dialog = 'dialog[open]';
const submit = dialog+' button[type=submit]';
const role = dialog+' select[name=group_access]';
const grants = '[data-grant-group]';
const group = id => '[data-shared-group="'+id+'"]';
const tab = '[data-team-filter=groups]';
const panel = '.team-panel';
const lookup = async (value, id) => {
  const search = dialog+' input[type=search]';
  await visible(search);
  await page.locator(search).fill(value);
  await click('[data-link-candidate="'+id+'"]');
};
const screen = async name => {
  if (process.env.SCREENSHOT_DIR) await page.screenshot({path:process.env.SCREENSHOT_DIR+'/team-'+name+'.webp'});
};
const fits = async selector => {
  const sizes = await page.$eval(selector, node => ({
    element:node.scrollWidth-node.clientWidth, body:document.body.scrollWidth-innerWidth,
    pos:node.getBoundingClientRect().right-innerWidth,
  }));
  assert.ok(Object.values(sizes).every(size=>size<=1), selector+' '+JSON.stringify(sizes));
};
const cancel = async () => {
  await page.keyboard.press('Escape');
  await gone(dialog);
};
const invite = async (chosen='30') => {
  await click(grants);
  await lookup('oper',9);
  await visible(role);
  assert.ok(await page.$eval(submit,button=>button.disabled));
  await page.select(role,chosen);
};
const expiration = date => page.$eval(dialog+' input[type=date]',(el,value)=>{
  el.value=value;
  el.dispatchEvent(new Event('input',{bubbles:true}));
},date);
const reviewImport = async () => {
  await click('[data-import-members]');
  await lookup('back',88);
  await visible('[data-team-preview]');
};
try {
  const fixture = await useTeamFixture(page);
  const {writes} = fixture;
  await page.setViewport({width:1280,height:800});
  await page.goto(base+'/repository/77/team');
  await click(tab);
  await visible(group(11));
  assert.match(await read(panel), /platform\/design-system/);
  assert.match(await read(panel), /Reporter/);
  await screen('groups');
  await page.locator('.team-search input').fill('missing');
  await gone(group(11));
  await page.locator('.team-search input').fill('design');
  await click(group(11)+' button');
  await visible(submit);
  assert.match(await read(dialog), /team\/demo/);
  await cancel();
  await click(group(11)+' button');
  await visible(submit);
  fixture.project.shared_with_groups[0].group_access_level=40;
  await click(submit);
  await visible(dialog+' [role=alert]');
  assert.match(await read(dialog), /access details changed/);
  await cancel();
  await visible(group(11));
  assert.match(await read(group(11)), /Maintainer/);
  assert.equal(writes.length,0);
  await invite();
  await expiration('2020-01-01');
  assert.ok(await page.$eval(submit,button=>button.disabled));
  await expiration('2033-12-31');
  await screen('grant');
  await page.$eval(submit,button=>{button.click();button.click();});
  await gone(dialog);
  await visible(group(9));
  assert.deepEqual(writes, [{method:'POST',path:'/projects/77/share',body:{
    group_id:9,group_access:30,expires_at:'2033-12-31',
  }}]);
  await click(group(9)+' button');
  await click(submit);
  await gone(dialog);
  await visible(group(11));
  assert.equal(await page.$(group(9)),null);
  assert.deepEqual(writes.at(-1),{method:'DELETE',path:'/projects/77/share/9',body:undefined});

  fixture.projectRole=40;
  await page.reload();
  await click(tab);
  await visible(group(11));
  assert.equal(await page.$(grants),null);
  assert.equal(await page.$(group(11)+' button'),null);
  await click('[data-team-filter=all]');
  await reviewImport();
  assert.match(await read(dialog), /pending@example.test/);
  assert.match(await read(dialog), /@alice/);
  assert.doesNotMatch(await read(dialog), /Owner/);
  await screen('import');
  fixture.users[1].access_level=10;
  await click(submit);
  await visible(dialog+' [role=alert]');
  await cancel();
  assert.equal(writes.length,2);
  await reviewImport();
  await click(submit);
  await visible('[data-team-partial]');
  assert.match(await read(dialog), /@leo.*Member limit/);
  assert.equal(await page.$(submit),null);
  await cancel();
  await visible('.team-table tbody');
  assert.match(await read(panel), /Alice/);
  fixture.partial=false;
  await reviewImport();
  assert.doesNotMatch(await read(dialog), /@alice/);
  await click(submit);
  await gone(dialog);
  await visible('.team-table tbody');
  assert.match(await read(panel), /Leo/);
  assert.deepEqual(writes.slice(2), Array.from({length:2},()=>({
    method:'POST',path:'/projects/77/import_project_members/88',body:{},
  })));

  await page.setViewport({width:320,height:640});
  await fits(panel);
  await reviewImport();
  await fits(dialog);
  await cancel();
  await page.goto(base+'/group/team');
  await click('.group-workspace button[aria-label=Team]');
  await visible('select.team-filter-select');
  await page.select('select.team-filter-select','groups');
  await visible(group(11));
  await fits(panel);
  await screen('groups-mobile');
  await invite('50');
  await visible(dialog+' [role=status]');
  assert.ok(await page.$(role+' option[value="5"]'));
  await fits(dialog);
  await screen('grant-mobile');
  fixture.groupRole=40;
  await click(submit);
  await visible(dialog+' [role=alert]');
  await cancel();
  await visible(group(11));
  assert.equal(await page.$(grants),null);
  assert.equal(writes.length,4);
  fixture.groupRole=50;
  await click('[data-team-refresh]');
  await invite('20');
  await click(submit);
  await gone(dialog);
  await visible(group(9));
  await fits(panel);
  assert.deepEqual(writes.at(-1),{method:'POST',path:'/groups/8/share',body:{group_id:9,group_access:20}});
  await click(group(9)+' button');
  await fits(dialog);
  await click(submit);
  await gone(dialog);
  await visible(group(11));
  assert.deepEqual(writes.at(-1),{method:'DELETE',path:'/groups/8/share/9',body:undefined});
  assert.equal(writes.length,6);
  assert.deepEqual(errors,[]);
  console.log('Team group grants and revocation, permissions, stale data, import preview and partial failures, 320px layout passed');
} catch (error) {
  await screen('failure');
  console.error((await read('body')).slice(-1000));
  throw error;
} finally {
  await browser.close();
}
