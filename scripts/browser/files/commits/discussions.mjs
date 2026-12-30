import assert from 'node:assert/strict';
import { file } from '../activity/fixture.mjs';
import { base, labels, language, mobile, workspace } from '../support/workspace.mjs';
import { commitFixture, parent, repo, sha } from './fixture.mjs';

const main=repo+'/commits/'+sha;
const path=main+'/discussions';
const reviewer={id:21,name:'Example Reviewer',username:'reviewer'};
const other={id:22,name:'Sofia Wu',username:'sofia'};
const date='2026-12-24T18:24:55Z';
const note=(id,body,author=reviewer,position)=>({
  id,body,author,position,created_at:date,updated_at:date,
  type:position?'DiffNote':'DiscussionNote',resolvable:false,system:false,
});
const thread=(id,...notes)=>({id,individual_note:false,notes});
const existing=[
  thread('feedback',note(1,'Please test a second workspace.',other)),
  {...thread('individual',note(2,'This looks good.')),individual_note:true},
];
const extra=[thread('extra',note(3,'See the issue for details.',other))];
const server=commitFixture();
const fallback=server.handle;
const posts=[];
let next=4;
let denied=false;
let conflict=false;
let readFails=true;
let pause;
const send=(req,body,status=200,headers={})=>req.respond({
  status,contentType:'application/json',body:body?JSON.stringify(body):'',headers,
});
server.handle=async(req)=>{
  const url=new URL(req.url());
  const route=url.pathname.slice(url.pathname.indexOf('/api/v4'));
  const method=req.method();
  if (route!==main+'/comments'&&!route.startsWith(path))return fallback(req);
  if(method==='GET'&&route===path){
    if(readFails)return send(req,{},503);
    return url.searchParams.get('page')==='2'?send(req,extra):send(req,existing,200,{'X-Next-Page':'2'});
  }
  const data=req.postData()&&JSON.parse(req.postData());
  if(method!=='GET'){
    posts.push({method,route,data});
    if (denied)return send(req,{},403);
    if (pause)await pause.promise;
  }
  if(route===main+'/comments'){
    const added={...thread('simple',note(next++,data.note)),individual_note:true};
    existing.unshift(added);
    return send(req,{note:data.note,author:reviewer,created_at:date},201);
  }
  if(route===path&&method==='POST'){
    const added=thread('thread-'+next,note(next++,data.body,reviewer,data.position));
    existing.unshift(added);
    return send(req,added,201);
  }
  const [id,,key]=route.slice(path.length+1).split('/');
  const discussion=existing.find(t=>t.id===id);
  const current=discussion?.notes.find(n=>n.id===Number(key));
  if(method==='GET'&&current)
    return send(req,conflict?{...current,body:'Changed elsewhere'}:current);
  if(method==='POST'&&discussion&&route.endsWith('/notes')){
    const reply=note(next++,data.body);
    discussion.notes.push(reply);
    return send(req,reply,201);
  }
  if(method==='PUT'&&current){
    current.body=data.body;
    return send(req,current);
  }
  if(method==='DELETE'&&current){
    discussion.notes=discussion.notes.filter(n=>n!==current);
    if(!discussion.notes.length)existing.splice(existing.indexOf(discussion),1);
    return send(req,null,204);
  }
  server.errors.push(method+' '+route);
  return send(req,{},404);
};
const {browser,page,click,visible,gone,fill,fits,text,value,screen}=await workspace(server);
const comments='[data-commit-view=comments]';
const changes='[data-commit-view=changes]';
const compose='.commit-compose';
const submit=compose+' button[type=submit]';
const feedback='[data-commit-thread=feedback]';
const individual='[data-commit-thread=individual]';
const edit='button[aria-label="'+labels['review.editComment']+'"]';
const remove='button[aria-label="'+labels['review.deleteComment']+'"]';
const shortcut='[aria-keyshortcuts="Control+Enter"]';
const commentField=compose+' textarea';
const fileForm='[data-review-draft=file]';
const lineForm='[data-review-draft=line]';
const card='.git-diff > article:first-child';
const fileButton=card+' header button[title="'+labels['diff.fileComment']+'"]';
const reply='button::-p-text('+labels['diff.reply']+')';
const draft='Keep the release notes up to date.';
const updated='The release now includes the fix.';
const awaitContains=(selector,content)=>page.waitForFunction((selector,content)=>document.querySelector(selector)?.innerText.includes(content),{},selector,content);
const save=individual+' button::-p-text('+labels['common.save']+')';
let stage='setup';
try{
  await page.goto(base+'/details/commit/'+sha,{waitUntil:'domcontentloaded'});
  stage='failure and retry';
  await click(comments);
  await visible('.commit-comments [role=alert]');
  assert.equal(await page.$(compose),null);
  readFails=false;
  await click('.commit-comments [role=alert] button');
  await visible(individual+' '+edit);
  assert.equal(await page.$(feedback+' '+edit),null);
  assert.equal(await page.$(individual+' '+reply),null);
  await click('[data-more-comments]');
  await visible('[data-commit-thread=extra]');
  await screen('commit-comments');
  stage='draft preserved between views, permission failure and retry without duplicate POST';
  await fill(commentField,draft);
  await click(changes);
  await visible(fileButton);
  await click(comments);
  await visible(commentField);
  assert.equal(await value(commentField),draft);
  denied=true;
  await click(submit+':enabled');
  await visible(compose+' [role=alert]');
  assert.equal(await value(commentField),draft);
  assert.equal(await text(compose+' [role=alert]'),labels['commits.noteDenied']);
  denied=false;
  pause=Promise.withResolvers();
  await click(submit+':enabled');
  await visible(submit+':disabled');
  await page.keyboard.down('Control');
  await page.keyboard.press('Enter');
  await page.keyboard.up('Control');
  pause.resolve();pause=undefined;
  await visible(compose+' [role=status]');
  await awaitContains('[data-commit-thread=thread-4]',draft);
  assert.equal(posts.length,2);
  assert.deepEqual(posts.at(-1),{method:'POST',route:path,data:{body:draft}});
  assert.equal(await value(commentField),'');
  stage='reply, edit and delete confirmation';
  await click(feedback+' '+reply);
  await fill(feedback+' textarea','Done');
  await click(feedback+' '+shortcut+':enabled');
  await gone(feedback+' textarea');
  await awaitContains(feedback,'Done');
  assert.deepEqual(posts.at(-1),{method:'POST',route:path+'/feedback/notes',data:{body:'Done'}});
  await click(individual+' '+edit);
  await fill(individual+' textarea',updated);
  conflict=true;
  await click(save);
  await awaitContains(individual,labels['commits.noteChanged']);
  assert.equal(await value(individual+' textarea'),updated);
  conflict=false;
  await click(save);
  await gone(individual+' textarea');
  await awaitContains(individual,updated);
  assert.deepEqual(posts.at(-1),{method:'PUT',route:path+'/individual/notes/2',data:{body:updated}});
  page.once('dialog',dialog=>void dialog.dismiss());
  await click(individual+' '+remove);
  assert.equal(posts.at(-1).method,'PUT');
  page.once('dialog',dialog=>void dialog.accept());
  await click(individual+' '+remove);
  await gone(individual);
  assert.equal(posts.at(-1).method,'DELETE');
  stage='single comment on mobile';
  await page.setViewport(mobile);
  await fill(commentField,'Ready to ship.');
  await click(compose+' [type=checkbox]');
  await click(submit+':enabled');
  await awaitContains('[data-commit-thread=simple]','Ready to ship.');
  assert.deepEqual(posts.at(-1),{method:'POST',route:main+'/comments',data:{note:'Ready to ship.'}});
  await fits('.commit-navigation');
  await fits('.commit-comments');
  await fits(feedback);
  await page.evaluate(()=>document.querySelector('.commit-navigation').scrollIntoView());
  await screen('commit-comments-mobile');
  stage='inline file and line discussions on exact SHA pair';
  await click(changes);
  await click(fileButton);
  await fill(fileForm+' textarea','Whole file');
  await click(fileForm+' '+shortcut+':enabled');
  await gone(fileForm);
  const scope={base_sha:parent,start_sha:parent,head_sha:sha,new_path:file,old_path:file};
  assert.deepEqual(posts.at(-1).data,{body:'Whole file',position:{position_type:'file',...scope}});
  await awaitContains(card,'Whole file');
  const row=await page.waitForFunction(()=>[...document.querySelectorAll('[data-diff-review-unit]')].find(el=>el.textContent.includes('loadSession(workspace)')));
  await row.asElement().$eval('.git-diff-comment-button:not(.git-diff-ai-button)',el=>el.click());
  await fill(lineForm+' textarea','This line');
  await click(lineForm+' '+shortcut+':enabled');
  await gone(lineForm);
  await awaitContains(card,'This line');
  assert.deepEqual(posts.at(-1).data,{body:'This line',position:{position_type:'text',...scope,new_line:1}});
  await click(comments);
  await awaitContains('.commit-comments','This line');
  await visible('.commit-thread-file');
  await fits('.commit-thread-file');
  stage='archived project cannot write';
  server.archived=true;
  await page.reload({waitUntil:'domcontentloaded'});
  await click(comments);
  await visible(feedback);
  assert.equal(await page.$(compose),null);
  assert.equal(await page.$(feedback+' '+reply),null);
  assert.equal(await page.$(feedback+' '+edit),null);
  await click(changes);
  await visible(card);
  assert.equal(await page.$(fileButton),null);
  assert.deepEqual(server.errors,[]);
  console.log('Commit comments, inline discussions, pagination, edit conflicts, delete, read-only and mobile passed',language);
}catch(error){
  console.error(stage,server.errors,posts.slice(-2),await page.evaluate(()=>document.body.innerText.slice(-1200)));
  await screen('commit-comments-failure');
  throw error;
}finally{
  pause?.resolve();
  await browser.close();
}
