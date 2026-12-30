import assert from 'node:assert/strict';
import {projectId,host} from '../../discussion/fixture.mjs';
import {commitFixture,sha,parent,project,repo,diffBody} from '../commits/fixture.mjs';
import {downloads} from '../support/downloads.mjs';
import {workspace,base,language,labels,mobile,desktop} from '../support/workspace.mjs';

const upstream=54;
const sibling=120;
const siblingSha='d'.repeat(40);
const ids={[projectId]:sha,[upstream]:parent,[sibling]:siblingSha};
const upstreamPath='company/session';
const siblingPath='reviewer/fork-with-a-very-long-name-to-test-overflow';
const server=commitFixture();
const fallback=server.handle;
const requests=[];
const reads=[];
const exports=[];
const forks=[];
const hidden={old_path:'before/old.ts',new_path:'after/new.ts',renamed_file:true,too_large:true,diff:'',new_file:false,deleted_file:false};
const removed={old_path:'legacy.ts',new_path:'legacy.ts',deleted_file:true,renamed_file:false,collapsed:true,diff:'',new_file:false};
const send=(req,data,status=200,headers={})=>req.respond({status,contentType:'application/json',body:JSON.stringify(data),headers});
let deny=false;
server.handle=async(req)=>{
  const url=new URL(req.url());
  const path=url.pathname.replace('/git-proxy/'+host,'');
  if(path===project)return send(req,{
    id:projectId,name:'Session',path_with_namespace:'team/session',
    web_url:'https://'+host+'/team/session',default_branch:'main',
    permissions:{project_access:{access_level:30}},forked_from_project:{id:upstream,path_with_namespace:upstreamPath,default_branch:'main'},
  });
  if(path==='/api/v4/projects/'+upstream+'/forks'){
    const query=Object.fromEntries(url.searchParams);
    forks.push(query);
    if(deny)return send(req,{},403);
    const fork={id:sibling,path_with_namespace:siblingPath,import_status:'finished'};
    if(query.search)return send(req,query.search==='reviewer'?[fork]:[]);
    return query.page==='1'?send(req,[{id:projectId,path_with_namespace:'team/session'}],200,{'X-Next-Page':'2'}):send(req,[fork]);
  }
  if(path.startsWith('/'+siblingPath+'/-/compare/')){
    exports.push(path+url.search);
    return req.respond({status:200,contentType:'text/plain',body:diffBody});
  }
  if(path===repo+'/commits/'+sha+'/diff')return send(req,[hidden]);
  const match=/^\/api\/v4\/projects\/(\d+)\/repository\/(.*)$/.exec(path);
  if(!match)return fallback(req);
  const id=Number(match[1]);
  const endpoint=match[2];
  if(endpoint==='branches'&&id!==projectId)
    return send(req,[{name:'main',default:true},{name:'other-'+id}]);
  if(endpoint==='commits/main')return send(req,{id:ids[id]});
  if(endpoint==='compare'){
    const query=Object.fromEntries(url.searchParams);
    requests.push({id,...query});
    const head={id:ids[id],short_id:ids[id].slice(0,8),title:'Compare fork branches',author_name:'Sofia Wu',committed_date:'2026-12-25T14:41:21Z'};
    return send(req,{commits:[head],commit:head,diffs:[hidden,removed]});
  }
  if(endpoint==='merge_base')return send(req,{id:parent});
  if(endpoint.startsWith('files/')&&endpoint.endsWith('/raw')){
    const path=decodeURIComponent(endpoint.slice(6,-4));
    const ref=url.searchParams.get('ref');
    if(['legacy.ts','before/old.ts','after/new.ts'].includes(path)){
      reads.push({id,path,ref});
      return req.respond({status:200,contentType:'text/plain',headers:{'X-Gitlab-Commit-Id':ref},body:path==='after/new.ts'?'afterChanged();\n':'beforeOld();\n'});
    }
  }
  return fallback(req);
};
const {page,browser,click,visible,gone,fill,fits,href,value,screen}=await workspace(server);
const modal='dialog.repository-remote[open][data-mode=compare]';
const toggle=modal+' [data-compare-forks]';
const submit=modal+' button[type=submit]';
const from=modal+' [name=from-project]';
const to=modal+' [name=to-project]';
const swap=modal+' button[aria-label="'+labels['files.swap']+'"]';
const mod='article[data-nav-path="after/new.ts"]';
const del='article[data-nav-path="legacy.ts"]';
const load=' [data-requested-patch] button:enabled';
const local=' [data-local-patch]';
let stage='setup';
let files;
try{
  files=await downloads(browser);
  await page.goto(base+'/files?branch=main',{waitUntil:'domcontentloaded'});
  await click('.repository-manage-branches');
  await click('.repository-branches-controls button::-p-text('+labels['files.compare']+')');
  await visible(submit+':disabled');
  assert.deepEqual(forks,[]);
  stage='current and upstream with equally named refs';
  await click(toggle);
  await visible('[data-more-forks]');
  assert.equal(await value(from),String(upstream));
  assert.equal(await value(to),String(projectId));
  assert.equal(await value('[name=from]'),'main');
  assert.equal(await value('[name=to]'),'main');
  await click(submit+':enabled');
  await visible(mod+load);
  assert.deepEqual(requests.at(-1),{id:projectId,from:parent,to:sha,straight:'false',from_project_id:String(upstream)});
  assert.deepEqual(reads,[]);
  await click(mod+load);
  await visible(mod+local);
  assert.deepEqual(reads.map(r=>r.id).sort(),[upstream,projectId].sort());
  await page.waitForFunction(selector=>document.querySelector(selector)?.innerText.includes('afterChanged'),{},mod);
  stage='fork pagination, exact swap and filtering that preserves selection';
  await click(modal+' [data-more-forks]');
  await page.waitForSelector(to+' option[value="'+sibling+'"]');
  await page.select(to,String(sibling));
  await gone(mod);
  await page.waitForFunction(()=>document.querySelector('[name=to]').list.querySelector('option[value=other-120]'));
  await fill('[name=fork]','reviewer');
  await page.waitForFunction(()=>document.querySelector('[name=to-project]').value==='120'&&!document.querySelector('.repository-compare-search [role=status]'));
  assert.equal(forks.at(-1).search,'reviewer');
  await click(swap);
  assert.equal(await value(from),String(sibling));
  assert.equal(await value(to),String(upstream));
  await click(swap);
  await click(modal+' input[name=straight]');
  await click(submit+':enabled');
  await visible(mod+load);
  assert.deepEqual(requests.at(-1),{id:sibling,from:parent,to:siblingSha,straight:'true',from_project_id:String(upstream)});
  assert.ok((await href('.repository-remote-commits a')).includes('/repository/120/details/commit/'+siblingSha));
  assert.ok((await href(mod+' a[href*="/files?"]')).includes('/repository/120/files?'));
  assert.ok((await href(del+' a[href*="/files?"]')).includes('/repository/54/files?'));
  await screen('compare-forks');
  stage='local reconstruction of a deleted file reads only the base project';
  await click(del+load);
  await visible(del+local);
  assert.deepEqual(reads.at(-1),{id:upstream,path:'legacy.ts',ref:parent});
  stage='fork export is pinned to the selected project pair';
  await files.verify(()=>click('[data-patch-format=diff]'),parent.slice(0,8)+'-'+siblingSha.slice(0,8)+'.diff',diffBody);
  assert.deepEqual(exports,['/'+siblingPath+'/-/compare/'+parent+'..'+siblingSha+'?format=diff&from_project_id=54']);
  stage='mobile layout, retry and reset';
  await page.setViewport(mobile);
  await fits(modal);
  await fits('.repository-compare-form');
  await fits(from);
  await fits(to);
  await page.$eval('.repository-compare-form',el=>el.scrollIntoView());
  await screen('compare-forks-mobile');
  await click(submit+':enabled');
  await page.waitForFunction(()=>document.activeElement?.matches('[data-compare-modify]'));
  await fits('.repository-compare-return');
  await screen('compare-forks-mobile-results');
  await click('[data-compare-modify]');
  assert.equal(await page.evaluate(()=>document.activeElement?.name),'from');
  deny=true;
  await fill('[name=fork]','deny');
  await visible('.repository-compare-search [role=alert]');
  deny=false;
  await click('[data-more-forks]');
  await gone('.repository-compare-search [role=alert]');
  assert.equal(await value(to),String(sibling));
  await click(toggle);
  await gone(from);
  await gone(mod);
  await visible(submit+':disabled');
  stage='large commit patch is fetched only on request from its parent and head';
  await page.setViewport(desktop);
  await page.goto(base+'/details/commit/'+sha,{waitUntil:'domcontentloaded'});
  await visible(mod+load);
  const before=reads.length;
  await click(mod+load);
  await visible(mod+local);
  await page.waitForFunction(selector=>document.querySelector(selector)?.innerText.includes('afterChanged'),{},mod);
  assert.deepEqual(reads.slice(before).sort((a,b)=>a.path.localeCompare(b.path)),[
    {id:projectId,path:'after/new.ts',ref:sha},{id:projectId,path:'before/old.ts',ref:parent},
  ]);
  assert.equal(await page.$(mod+' .git-diff-comment-button:not(.git-diff-ai-button)'),null);
  await screen('commit-local-patch');
  assert.deepEqual(server.errors,[]);
  console.log('Fork selection, swapping identical refs, SHA-pinned downloads, local patches, mobile and retries passed',language);
}catch(error){
  console.error(stage,server.errors,requests,forks,reads,await page.evaluate(()=>document.body.innerText.slice(-1300)));
  await screen('compare-forks-failure');
  throw error;
}finally{
  await browser.close();
  files?.close();
}
