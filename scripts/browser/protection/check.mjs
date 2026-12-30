import { checkProtectionPatterns } from './patterns.mjs';
import { checkProtectionOptions } from './advanced.mjs';
import assert from 'node:assert/strict';
import puppeteer from 'puppeteer-core';
import { mockProxy } from '../mock-proxy.mjs';

const base = process.env.BASE ?? 'http://localhost:1420';
const browser = await puppeteer.launch({
  executablePath: process.env.CHROME_PATH ?? '/usr/bin/google-chrome',
  args: ['--no-sandbox'],
});
const page = await browser.newPage();
page.setDefaultTimeout(25000);
const errors = [];
page.on('pageerror', error => errors.push(error));
try {
  await page.setViewport({ width: 1280, height: 900 });
  await page.evaluateOnNewDocument(() => {
    localStorage.setItem('githome.language', 'en');
    localStorage.setItem('githome:connections', JSON.stringify({
      activeId: 'test',
      items: [{id:'test',provider:'gitlab',gitlabUrl:'https://gitlab.example',gitToken:'test'}],
    }));
  });
  const members = ['alex','ivan','ann'].map((username,i)=>({id:i+1,username,name:username,access_level:40}));
  const branch = 'release/1';
  const rule = {name:'main', inherited:true,allow_force_push:false,merge_access_levels:[{id:1,access_level:40}],push_access_levels:[{id:2,access_level:0}]};
  const rules = [rule,{...rule,name:'release/*'}];
  const writes = [];
  let deny = true;
  let access = 40;
  await mockProxy(page,'*/git-proxy/*', async req=>{
    const path = decodeURIComponent(new URL(req.url()).pathname.split('/api/v4').at(-1));
    const send=(data,status=200)=>req.respond({status,contentType:'application/json',body:JSON.stringify(data)});
    if(path==='/user')return send(members[0]);
    if(path==='/projects/77')return send({id:77,name:'Test',path_with_namespace:'group/test',web_url:'https://gitlab.example/group/test',permissions:{project_access:{access_level:access}},shared_with_groups:[{group_id:50,group_name:'QA',group_access_level:30}]});
    if(path==='/projects/77/members/all')return send(members);
    if(path==='/projects/77/repository/branches')return send([{name:'main'},{name:branch},{name:'dev'}]);
    if(path==='/projects/77/repository/branches/'+branch)return send({name:branch});
    if(path.startsWith('/projects/77/protected_branches')){
      const method = req.method();
      if(method==='GET')return send(rules);
      if(deny){deny=false;return send({message:'denied'},403)}
      const body = req.postData() && JSON.parse(req.postData());
      writes.push({method,path,body});
      if(method==='POST'){
        rules.push({...rule,name:body.name,inherited:false,merge_access_levels:body.allowed_to_merge.map((x,i)=>({...x,id:i+10}))});
        return send(rules.at(-1),201);
      }
      if(method==='PATCH'){
        const current = rules.at(-1);
        for(const entry of body.allowed_to_merge){
          if(entry._destroy)current.merge_access_levels=current.merge_access_levels.filter(x=>x.id!==entry.id);
          else current.merge_access_levels.push({...entry,id:44});
        }
        return send(current);
      }
      if(method==='DELETE'){rules.pop();return send(null,204)}
    }
    return send([]);
  });
  const confirm = () => page.locator('dialog.protection-confirm[open] footer button:last-child').click();
  const click = text=>page.locator('::-p-text('+text+')').click();
  await page.setViewport({width:1450,height:900});
  const filterPosition = async label => {
    const input = await page.waitForSelector('input[aria-label="'+label+'"]');
    const {x,y,height} = await input.boundingBox();
    return {x,y,height};
  };
  await page.goto(base+'/repository/77/team');
  const teamPosition = await filterPosition('Search members');
  await page.click('.workbench-sections button[title="Settings"]');
  assert.deepEqual(await filterPosition('Search by branch or pattern'),teamPosition);
  await page.waitForSelector('article');
  await page.type('input[aria-label="Search by branch or pattern"]','REL');
  assert.deepEqual(await page.$$eval('article code',nodes=>nodes.map(n=>n.textContent)),['release/*']);
  await page.select('select[aria-label="Source"]','project');
  assert.equal(await page.$('article'),null);
  await page.select('select[aria-label="Source"]','group');
  await page.waitForSelector('article');
  await click('Add rule');
  await page.waitForSelector('#branch-value');
  await page.click('#branch-value');
  await page.waitForSelector('[data-branch="release/1"]');
  assert.equal(await page.$('[data-branch="main"]'),null);
  await page.type('input[aria-label="Search branches"]','rel');
  assert.equal(await page.$('[data-branch="dev"]'),null);
  await page.keyboard.press('Enter');
  await page.waitForFunction(()=>document.querySelector('#branch-value')?.textContent==='release/1');
  const merge = '[data-access="merge_access_levels"]';
  const push = '[data-access="push_access_levels"]';
  await page.click(push);
  await click('Roles and groups');
  await page.locator('[role=dialog] ::-p-text(QA)').click();
  assert.match(await page.$eval(push,el=>el.textContent),/QA/);
  await page.locator('[role=dialog] ::-p-text(QA)').click();
  await page.keyboard.press('Escape');
  assert.match(await page.$eval(push,el=>el.textContent),/No one/);
  await page.click(merge);
  await page.waitForSelector('[role="status"]');
  const pick=async username=>page.evaluate(username=>{
    const picker=document.querySelector('[data-user-picker]');
    Array.from(picker.querySelectorAll('button')).find(b=>b.textContent.includes('@'+username)).click();
  },username);
  await pick('alex');
  await page.type('[data-user-picker] input','ivan');
  await pick('ivan');
  await click('Done');
  assert.match(await page.$eval(merge,el=>el.textContent),/@alex.*@ivan/);
  await click('Save');
  await confirm();
  await page.waitForFunction(()=>document.body.innerText.includes('403'));
  await click('Save');
  await confirm();
  await page.waitForSelector('article button');
  assert.deepEqual(writes[0].body,{name:branch,allow_force_push:false,push_access_level:0,allowed_to_merge:[{user_id:1},{user_id:2}]});
  await page.setViewport({width:390,height:820});
  await page.click('article button[aria-label="Edit access"]');
  await page.waitForSelector(merge);
  await page.click(merge);
  await page.waitForSelector('[data-user-picker]');
  assert.equal(await page.$('#branch-value'),null);
  assert.ok(await page.$eval('[data-user-picker]', el=>{
    const rect=el.getBoundingClientRect();
    return rect.left>=0 && rect.right<=innerWidth && rect.bottom<=innerHeight;
  }));
  await pick('alex');
  await pick('ann');
  await click('Done');
  await click('Save');
  await confirm();
  await page.waitForSelector('article button');
  assert.deepEqual(writes[1].body,{allowed_to_merge:[{id:10,_destroy:true},{user_id:3}]});
  await page.click('article button[aria-label="Unprotect"]');
  await page.waitForSelector('dialog.protection-confirm[open]');
  await page.keyboard.press('Escape');
  await page.waitForSelector('dialog.protection-confirm', {hidden:true});
  assert.equal(writes.length,2);
  await page.click('article button[aria-label="Unprotect"]');
  await confirm();
  await page.waitForFunction(()=>!document.querySelector('article button'));
  assert.deepEqual(writes.map(w=>w.method),['POST','PATCH','DELETE']);
  assert.equal(writes[2].path,'/projects/77/protected_branches/'+branch);
  access=30;
  await page.reload();
  await page.waitForFunction(()=>document.body.innerText.includes('Read only'));
  assert.equal(await page.evaluate(()=>document.body.innerText.includes('Add rule')),false);
  assert.deepEqual(errors,[]);
  console.log('Branch protection checks passed');
  await checkProtectionOptions(browser,base);
  await checkProtectionPatterns(browser,base);
} catch(error){
  console.error(await page.evaluate(()=>document.body.innerText.slice(-1200)),errors);
  if (process.env.GITHOME_SCREENSHOTS) await page.screenshot({path:process.env.GITHOME_SCREENSHOTS+'/protection-failed.webp'});
  throw error;
} finally {await browser.close()}
