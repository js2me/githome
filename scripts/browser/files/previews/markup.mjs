import assert from 'node:assert/strict';
import {host,projectId} from '../../discussion/fixture.mjs';
import {workspace,base,labels,mobile,language} from '../support/workspace.mjs';
import {previewFixture,monitorExternal} from './fixture.mjs';

const commit='b'.repeat(40);
const file='Docs #1.adoc';
const content='= Product guide\n\nExample content';
const fallback=previewFixture({[file]:content});
const raw='/api/v4/projects/'+projectId+'/repository/files/'+encodeURIComponent(file)+'/raw';
const blob='/team/session/-/blob/'+commit+'/'+encodeURIComponent(file);
const server={
  errors:fallback.errors,
  stale:false,
  reads:[],
  async handle(req){
    const url=new URL(req.url());
    const path=url.pathname.replace('/git-proxy/'+host,'');
    if(path===raw){
      return req.respond({status:200,contentType:'text/plain',headers:{'X-Gitlab-Commit-Id':commit},body:content});
    }
    if(path===blob){
      server.reads.push(Object.fromEntries(url.searchParams));
      return req.respond({status:200,contentType:'application/json',body:JSON.stringify({
        id:'a'.repeat(40),path:file,rich_viewer:'markup',permalink:server.stale?blob.replace(commit,'c'.repeat(40)):blob,
        html:`<div class="blob-viewer" data-type="rich" data-rich-type="markup" data-path="${file}"><div class="file-content js-markup-content md">
          <h1 onclick="window.previewAttack++">Product guide</h1>
          <p style="background: url(https://untrusted.invalid/css)">Example content</p>
          <img src="https://untrusted.invalid/image" onerror="window.previewAttack++" alt="Image caption" />
          <p><a href="https://untrusted.invalid/doc">Read the docs</a></p>
          <iframe src="https://untrusted.invalid/frame"></iframe><script>window.previewAttack++</script>
          <div class="hidden"><strong>More information</strong></div>
          <style>@import 'https://untrusted.invalid/style';</style>
        </div><button>Outside content</button></div>`,
      })});
    }
    return fallback.handle(req);
  },
};
const {page,browser,click,visible,text,fits,screen}=await workspace(server);
const article='[data-preview-markup]';
const url=base+'/files?branch=main&file='+encodeURIComponent(file);
const menu='button[aria-label="'+labels['files.fileActions']+'"]';
async function toggle(){
  await click(menu);
  await click('.repository-file-menu button:first-child');
}
try{
  const external=await monitorExternal(page);
  await page.setViewport(mobile);
  await page.goto(url,{waitUntil:'domcontentloaded'});
  await visible(article+' h1');
  await fits('.repository-files-toolbar');
  assert.ok(await page.$eval('.repository-files-toolbar',node=>node.clientHeight<=44));
  await fits('.repository-create summary');
  await fits(article);
  await screen('markup-mobile');
  assert.equal(await text(article+' h1'),'Product guide');
  assert.ok((await text(article)).includes('Image caption'));
  assert.ok(!(await text(article)).includes('Outside content'));
  assert.equal(await page.$(article+' :is(img,script,iframe,[src],[style],[href],[class],[onclick])'),null);
  await click(article+' h1');
  assert.deepEqual(server.reads,[{format:'json',viewer:'rich',expanded:'true'}]);
  assert.deepEqual(external,[]);
  assert.equal(await page.evaluate(()=>window.previewAttack),0);
  await toggle();
  await visible('[data-source-line="1"]');
  server.stale=true;
  await toggle();
  await visible('[data-preview-error]');
  assert.equal(await text('[data-preview-error] p'),labels['preview.server']);
  await click('[data-preview-error] button');
  await visible('[data-source-line="1"]');
  assert.deepEqual(server.errors,[]);
  assert.deepEqual(external,[]);
  console.log('Pinned GitLab markup, no active content, stale-version fallback and mobile toolbar passed',language);
}catch(error){
  console.error(server.errors,server.reads,await page.evaluate(()=>document.body.innerText.slice(-650)));
  await screen('markup-failure');
  throw error;
}finally{await browser.close();}
