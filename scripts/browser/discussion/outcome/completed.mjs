import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import puppeteer from 'puppeteer-core';
import {mockProxy} from '../../mock-proxy.mjs';
import {host, iid, mrApiPath, projectId} from '../fixture.mjs';
import {createOutcomeFixture} from './fixture.mjs';

const base = process.env.BASE ?? 'http://localhost:1420';
const language = process.env.TEST_LANGUAGE ?? 'en';
const strings = JSON.parse(await readFile(
  new URL('../../../../src/shared/lib/i18n/locales/' + language + '.json',import.meta.url),'utf8'));
const user = {id:21,username:'reviewer',name:'Example Reviewer'};
const viewer = 'gid://gitlab/User/' + user.id;
const browser = await puppeteer.launch({
  executablePath:process.env.CHROME_PATH ?? '/usr/bin/google-chrome',
  args:['--no-sandbox','--disable-dev-shm-usage'],
});
const page = await browser.newPage();
const errors = [];
const dialog = 'dialog.draft-review[open]';
const prompt = 'dialog.draft-confirm[open]';
const choose = dialog + ' [data-draft-outcome]';
const summary = dialog + ' [data-draft-summary]';
const submit = dialog + ' [data-draft-publish-all]';
const warning = ' [data-review-consequence]';
const option = choose + ' option[value=reviewed]';
const decision = ['publish',{ids:[],reviewer_state:'reviewed'}];
const visible = selector => page.waitForSelector(selector,{visible:true});
const click = selector => page.locator(selector).click();
const response = (request,content) => request.respond({
  status:200,contentType:'application/json',body:JSON.stringify(content),
});
const screenshot = async name => {
  if(process.env.GITHOME_SCREENSHOTS) await page.screenshot({
    path: process.env.GITHOME_SCREENSHOTS + '/reviewed-' + name + '-' + language + '.webp',
  });
};
const checkWidth = async selector => {
  assert.ok(await page.$eval(selector, node =>
    node.getBoundingClientRect().left >= 0 && node.getBoundingClientRect().right <= innerWidth &&
    [node,...node.querySelectorAll('.gh-dialog-body,button,select,textarea')].every(
      field => field.scrollWidth <= field.clientWidth + 1
    )),selector);
};
let server;
let state;
let updated;
let permission;
const open = async (mode,empty=false) => {
  if(server) assert.deepEqual(server.errors,[]);
  server = createOutcomeFixture();
  server.mode=mode;
  if(empty) server.drafts.length=0;
  state=mode==='requested'?'REQUESTED_CHANGES':'REVIEW_STARTED';
  updated='2026-12-28T17:30:12Z';
  permission=true;
  await page.goto(base+'/repository/'+projectId+'/merge-requests/'+iid);
  if(empty){
    await click('details:has([data-review-menu]) > summary');
    await click('[data-review-menu]');
  }else await click('[data-draft-review]');
  await visible(choose+':enabled');
  await visible(summary+':enabled');
  if(mode==='legacy') return;
  await page.waitForSelector(option+':enabled');
  await page.select(choose,'reviewed');
  await visible(dialog+warning);
  assert.ok((await page.$eval(dialog+warning,n=>n.textContent)).includes(strings['draftReview.clearRequested']));
};
const confirm = async () => {
  await click(submit+':enabled');
  await visible(prompt+warning);
  assert.ok((await page.$eval(prompt+warning,n=>n.textContent)).includes(strings['draftReview.clearRequested']));
};
const finish = async (status='markedReviewed') => {
  await click(prompt+' footer button:last-child');
  const message=dialog+' footer [role='+(status==='markedReviewed'?'status':'alert')+']';
  await visible(message);
  assert.ok((await page.$eval(message,n=>n.innerText)).includes(strings['draftReview.'+status]),status);
};
try{
  page.setDefaultTimeout(12000);
  page.on('pageerror',err=>errors.push(err.stack));
  page.on('dialog', d=>d.accept());
  await page.setViewport({width:1350,height:840});
  await page.evaluateOnNewDocument((host,language)=>{
    const account={id:crypto.randomUUID(),provider:'gitlab',gitlabUrl:'https://'+host,gitToken:'fixture'};
    localStorage.setItem('githome.language',language);
    localStorage.setItem('githome:connections',JSON.stringify({activeId:account.id,items:[account]}));
  },host,language);
  await mockProxy(page,'*/git-proxy/'+host+'/*', request=>{
    const path=new URL(request.url()).pathname.replace('/git-proxy/'+host,'');
    const body=JSON.parse(request.postData()||'{}');
    if(path===mrApiPath+'/reviewers')
      return response(request,[{user,state:state.toLowerCase()}]);
    if(path==='/api/graphql' && body.query?.includes('query MyReviewState')){
      if(server.mode==='legacy' || body.variables.path!=='team/session' || body.variables.iid!==String(iid))
        server.errors.push(body.variables);
      return response(request,{data:{
        currentUser:{id:viewer},
        project:{id:'gid://gitlab/Project/'+projectId,mergeRequest:{
          id:'101',iid:String(iid),diffHeadSha:server.head,allowsMultipleReviewers:true,
          userPermissions:{createNote:permission},reviewers:{
            pageInfo:{hasNextPage:false},
            nodes:[{id:viewer,mergeRequestInteraction:{reviewState:state,approved:false,updatedAt:updated}}],
          },
        }},
      }});
    }
    if(path===mrApiPath+'/draft_notes/bulk_publish' && body.reviewer_state==='reviewed' && server.mode!=='ignored')
      state='REVIEWED';
    return server.handle(request);
  });

  await open('requested');
  await click(dialog+' [data-draft-select-all]');
  await visible(summary+':optional');
  await checkWidth(dialog);
  await screenshot('desktop');
  await confirm();
  await checkWidth(prompt);
  assert.equal(await page.$(prompt+' [data-draft-preview]'),null);
  await screenshot('confirm');
  await finish();
  assert.deepEqual(server.writes,[decision]);
  assert.equal(server.drafts.length,2);
  console.log('✓ Explicitly finish a re-review without approval or publishing retained drafts');

  await open('withComments');
  const text='Verified locally.';
  await page.locator(summary).fill(text);
  await confirm();
  await finish();
  assert.deepEqual(server.writes,[['publish',{ids:[1,2],note:text}],decision]);
  console.log('✓ Publish the chosen comments first and confirm the recorded state separately');

  await open('changed',true);
  await confirm();
  updated='2026-12-30T11:18:00Z';
  await finish('completionFailed');
  assert.deepEqual(server.writes,[]);
  await open('lost');
  await confirm();
  permission=false;
  await finish('revisionChanged');
  assert.deepEqual(server.writes,[]);
  await open('concurrent');
  await click(dialog+' [data-draft-select-all]');
  await confirm();
  server.drafts[0].note='Changed in another tab';
  await finish('changed');
  assert.deepEqual(server.writes,[]);
  console.log('✓ New decisions, changed drafts and permission loss block stale submissions');

  await open('ignored',true);
  await confirm();
  await finish('completionFailed');
  assert.deepEqual(server.writes,[decision]);
  await open('legacy');
  assert.equal(await page.$(option),null);
  assert.deepEqual(server.writes,[]);
  console.log('✓ A 204 without a matching state is not a successful review, older versions keep normal choices');

  await open('phone',true);
  await page.setViewport({width:320,height:620});
  await checkWidth(dialog);
  await confirm();
  await checkWidth(prompt);
  await screenshot('phone');
  await finish();
  assert.deepEqual(server.writes,[decision]);
  assert.deepEqual(server.errors,[]);
  assert.deepEqual(errors,[]);
  console.log('✓ Reviewed without a comment at 320px',language);
} catch(error) {
  console.error({state,errors,requests:server?.writes,unexpected:server?.errors});
  console.error(await page.evaluate(()=>[...document.querySelectorAll('dialog[open]')].map(n=>n.innerText.slice(-650))));
  await screenshot('error');
  throw error;
} finally {
  await browser.close();
}
