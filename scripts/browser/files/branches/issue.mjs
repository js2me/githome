import assert from 'node:assert/strict';
import { host,projectId } from '../../discussion/fixture.mjs';
import {createActivityFixture} from '../activity/fixture.mjs';
import {workspace,language,labels,base,mobile} from '../support/workspace.mjs';
const project='/api/v4/projects/'+projectId;
const repo=project+'/repository';
const user={id:8,username:'Case.User',name:'Riley'};
const iid=5;
const initialName='trunk';
const tag='stable/1.0';
const issuePath=project+'/issues/'+iid;
const date=new Date().toISOString();
const commit={id:'a'.repeat(40),parent_ids:[],title:'Setup',author_name:'Riley',committed_date:date};
const branch=initialName;
const template='%{id}-%{branch_creator}/%{title}';
const generated=iid+'-Case-User/fix-issue';
const safe=iid+'-confidential-issue';
const issue={id:55,iid,project_id:projectId,state:'opened',title:'Fix issue!',confidential:false,
 author:user,labels:[],assignees:[],milestone:null,user_notes_count:0,subscribed:false,
 created_at:date,updated_at:date,web_url:'https://'+host+'/team/session/-/issues/'+iid};
const route=base+'/issues/'+iid;
function fixture(blank,task){
  const fallback=createActivityFixture();
  const item={...issue,issue_type:task?'task':'issue',web_url:issue.web_url.replace('/issues/',task?'/work_items/':'/issues/')};
  const server={
    list:[],
    errors:fallback.errors,reads:[],writes:[],changed:false,
    empty:blank,fail:blank,created:'',
    async handle(req){
      const url=new URL(req.url());
      const path=url.pathname.replace('/git-proxy/'+host,'');
      const send=(body,status=200)=>req.respond({status,contentType:'application/json',body:JSON.stringify(body)});
      if(path===project) return send({
        id:projectId,name:'Session',path_with_namespace:'team/session',web_url:'https://'+host+'/team/session',
        empty_repo:server.empty,default_branch:initialName,issue_branch_template:template,
      });
      if(path===project+'/issues'){
        const type=url.searchParams.get('issue_type');
        server.list.push(type);
        return send(type==='task'&&url.searchParams.get('state')==='opened'?[item]:[]);
      }
      if(path===issuePath) return send({...item,confidential:blank||server.changed});
      if(path.startsWith(issuePath+'/')||[project+'/labels',project+'/members/all',project+'/milestones'].includes(path))
        return send([]);
      if(path==='/api/v4/user')return send(user);
      if(path===repo+'/branches'&&req.method()==='POST'){
        const body=JSON.parse(req.postData());
        server.writes.push(body);
        if(server.fail){
          server.fail=false;
          return send({message:'Denied'},403);
        }
        server.created=body.branch;
        return send({name:body.branch,commit},201);
      }
      if(path===repo+'/commits'&&req.method()==='POST'){
        server.writes.push(JSON.parse(req.postData()));
        server.empty=false;
        return send(commit,201);
      }
      if(path.startsWith(repo+'/'))server.reads.push(path+url.search);
      if(path===repo+'/branches')return send(server.empty?[]:[{name:branch,default:true,commit},{name:generated,commit},...(server.created?[{name:server.created,commit}]:[])]);
      if(path.startsWith(repo+'/branches/'))return path.endsWith('/'+branch)?send({name:branch,commit}):send({},404);
      if(path===repo+'/tags')return send([{name:tag}]);
      if(path===repo+'/tags/'+encodeURIComponent(tag))return send({name:tag,commit});
      if(path===repo+'/commits/'+commit.id) return send(commit);
      return fallback.handle(req);
    },
  };
  return server;
}
const dialog='dialog[open][data-issue-branch-dialog]';
const submit=dialog+' button[type=submit]';
const source=dialog+' [name=source]';
const kind=dialog+' [name=kind]';
const name=dialog+' [name=branch]';
const failure=dialog+' [role=alert]';
async function check(blank,task=false){
  const server=fixture(blank,task);
  const {page,browser,click,fill,visible,gone,fits,text,value,screen}=await workspace(server);
  let stage='open issue';
  try{
    if(task){
      stage='find Task in work items by issue type';
      await page.goto(base+'/issues',{waitUntil:'domcontentloaded'});
      await click('.issue-board-filter-toggle');
      await page.select('.issue-board-filter-fields [name=issue_type]','task');
      await click('.issue-board-filters button[type=submit]');
      await click('a[href*="/issues/'+iid+'?"]');
      assert.ok(server.list.includes('task'));
    }else await page.goto(route,{waitUntil:'domcontentloaded'});
    await click('[data-issue-branch]');
    await visible(dialog);
    let expected;
    if(task){
      stage='Task starts from a branch';
      expected=generated+'-2';
      await visible(submit+':enabled');
      assert.equal(await value(name),expected);
      assert.equal(await text(dialog+' h2'),labels['issueBranch.task'].replace('{{iid}}',String(iid)));
      assert.equal(await value(source),branch);
      await screen('task-branch');
    }else if(!blank){
      stage='project template and duplicate suffix';
      expected=generated+'-2';
      await visible(submit+':enabled');
      assert.equal(await value(name),expected);
      assert.equal(await value(source),branch);
      await screen('issue-branch');
      await fill(name,generated);
      await visible(submit+':disabled');
      assert.equal(await text(failure),labels['files.branchExists']);
      await fill(name,expected);
      stage='typed tag and stale issue';
      await page.select(kind,'tags');
      await fill(source,tag);
      server.changed=true;
      await click(submit+':enabled');
      await visible(failure);
      assert.equal(await text(failure),labels['issueBranch.changed']);
      assert.deepEqual(server.writes,[]);
      server.changed=false;
    } else {
      expected=safe;
      stage='confidential name and explicit initialization';
      await page.setViewport(mobile);
      await fits(dialog);
      await fits(dialog+' fieldset');
      await screen('issue-branch-empty-mobile');
      assert.equal(await value(name),safe);
      await visible(submit+':disabled');
      await click(dialog+' [name=initialize]');
      await click(submit+':enabled');
      stage='first step confirmed, branch denied';
      await visible(failure);
      assert.equal(await value(source),commit.id);
      assert.equal(await value(kind),'sha');
      await screen('issue-branch-retry-mobile');
      assert.equal(server.writes.length,2);
      assert.deepEqual(server.writes[0],{branch,commit_message:labels['initial.readme'],actions:[{action:'create',file_path:'README.md',content:''}]});
      assert.ok(!JSON.stringify([server.writes,server.reads]).includes('fix-issue'));
    }
    stage='create branch by SHA and navigate';
    await click(submit+':enabled');
    await gone(dialog);
    await page.waitForFunction((expected)=>location.pathname.endsWith('/files')&&new URLSearchParams(location.search).get('branch')===expected,{},expected);
    assert.equal(new URL(page.url()).searchParams.get('account'),'files');
    assert.equal(server.writes.length,blank?3:1);
    assert.deepEqual(server.writes.at(-1),{branch:expected,ref:commit.id});
    if(task)assert.ok(server.reads.some((entry)=>entry.endsWith('/branches/'+branch)));
    else if(!blank) assert.ok(server.reads.some((entry)=>entry.includes('/tags/'+encodeURIComponent(tag))));
    assert.deepEqual(server.errors,[]);
  } catch(error) {
    console.error(stage,server.errors,server.writes,server.reads.slice(-9),page.url(),await page.evaluate(()=>document.body.innerText.slice(-850)));
    await screen('issue-branch-failure');
    throw error;
  }finally{await browser.close();}
}
await check(false);
await check(true);
await check(false,true);
console.log('Issue branch, tag source, template, duplicate, confidentiality, initialization, retry and navigation verified',language);
