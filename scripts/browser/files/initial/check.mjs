import assert from 'node:assert/strict';
import { host, projectId } from '../../discussion/fixture.mjs';
import { createActivityFixture } from '../activity/fixture.mjs';
import { workspace, language, labels, base, mobile } from '../support/workspace.mjs';

const fallback=createActivityFixture();
const project='/api/v4/projects/'+projectId;
const repo=project+'/repository';
const branch='default/main';
const alt='release/start';
const readme='README.md';
const commit={id:'a'.repeat(40),parent_ids:[],title:'Setup',author_name:'Riley',committed_date:new Date().toISOString()};
const server={
  errors:fallback.errors,
  writes:[],
  created:false,archived:false,moved:false,
  trees:[],projects:0,
  async handle(req){
    const url=new URL(req.url());
    const path=url.pathname.replace('/git-proxy/'+host,'');
    const send=(body,status=200)=>req.respond({status,contentType:'application/json',body:JSON.stringify(body)});
    if(path===project){
      ++server.projects;
      return send({
        id:projectId,name:'Session',path_with_namespace:'team/session',archived:server.archived,
        web_url:'https://'+host+'/team/session',empty_repo:!(server.moved||server.created),
        default_branch:server.created?alt:branch,
      });
    }
    if(path===repo+'/branches') return send(server.created?[{name:alt,default:true,can_push:true,commit}]:[]);
    if(path===repo+'/tree'){
      server.trees.push(url.searchParams.get('ref'));
      return send([{path:readme,name:readme,type:'blob'}]);
    }
    if(path===repo+'/commits'&&req.method()==='POST'){
      server.writes.push(JSON.parse(req.postData()));
      server.created=true;
      return send(commit,201);
    }
    if(path===repo+'/files/'+readme+'/raw') return req.respond({status:200,contentType:'text/plain',body:'# Session\n'});
    return fallback.handle(req);
  }
};
const {page,browser,click,fill,visible,gone,fits,text,value,screen}=await workspace(server);
const dialog='dialog[open][data-mode=create]';
const submit=dialog+' button[type=submit]:enabled';
const failure=dialog+' [role=alert]';
const launch=async()=>page.goto(base+'/files',{waitUntil:'domcontentloaded'});
let stage='initial state';
try {
  await launch();
  await visible('[data-initial-readme]');
  assert.ok((await text('[data-empty-repository]')).includes(branch));
  assert.deepEqual(server.trees,[]);
  await screen('empty-project');
  await page.setViewport(mobile);
  await fits('[data-empty-repository]');
  await screen('empty-project-mobile');
  stage='initial README form and custom default branch';
  await click('[data-initial-readme]');
  await visible(dialog);
  assert.equal(await value(dialog+' [name=path]'),readme);
  assert.equal(await value(dialog+' [name=branch]'),branch);
  assert.equal(await value(dialog+' [name=message]'),labels['initial.message']);
  assert.equal(await value(dialog+' [name=content]'),'# Session\n');
  assert.equal(await page.$(dialog+' [name=openRequest]'),null);
  await fits(dialog);
  await screen('first-commit-mobile');
  stage='stale empty project keeps draft';
  await fill(dialog+' [name=branch]',alt);
  await fill(dialog+' [name=message]','Setup');
  await fill(dialog+' [name=content]','# Session\n\nHello!');
  server.moved=true;
  await click(submit);
  await visible(failure);
  assert.equal(await text(failure),labels['initial.changed']);
  assert.deepEqual(server.writes,[]);
  assert.equal(await value(dialog+' [name=content]'),'# Session\n\nHello!');
  stage='first commit refreshes project, branch, and tree';
  const projects=server.projects;
  server.moved=false;
  await click(submit);
  await gone(dialog);
  await page.waitForFunction((alt)=>{
    const q=new URLSearchParams(location.search);
    return q.get('file')==='README.md'&&q.get('branch')===alt;
  },{},alt);
  await visible('.repository-file-header');
  assert.ok(server.projects>=projects+2);
  assert.ok(server.trees.includes(alt));
  assert.deepEqual(server.writes,[{branch:alt,commit_message:'Setup',actions:[{action:'create',file_path:readme,content:'# Session\n\nHello!'}]}]);
  stage='archived project cannot initialize';
  server.archived=true;
  server.created=false;
  const archived = await workspace(server);
  try {
    await archived.page.goto(base+'/files',{waitUntil:'domcontentloaded'});
    await archived.visible('[data-empty-repository]');
    assert.equal(await archived.page.$('[data-empty-repository] button'),null);
  } finally {
    await archived.browser.close();
  }
  assert.deepEqual(server.errors,[]);
  console.log('Verified empty projects, stale draft, first commit and read-only state',language);
} catch(error) {
  console.error(stage,server.errors,server.writes,server.trees,await page.url(),await page.evaluate(()=>document.body.innerText.slice(-900)));
  await screen('empty-failure');
  throw error;
} finally {
  await browser.close();
}
