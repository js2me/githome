import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { writeFileSync } from 'node:fs';
import { workspace,language,labels,base,mobile } from '../support/workspace.mjs';
import { monitorExternal,previewFixture } from './fixture.mjs';

const name='Handbook.rmd';
const text=[
  '# Handbook first page',
  'A **local** document [docs](https://untrusted.invalid/docs).',
  '![Map caption](https://untrusted.invalid/map.png)',
  '<img src="https://untrusted.invalid/html.png" onerror="window.previewAttack++">',
  '<script>window.previewAttack++</script>',
  '[never](javascript:window.previewAttack++)',
  '<style>@import "https://untrusted.invalid/s.css";</style>',
  '- [x] Task checked\n- [ ] Task incomplete',
  '| First column | Other |\n|---|---|\n| Good | '+('long'.repeat(48))+' |',
  '~~~js\nconst item = "<ok>";\n'+'ab'.repeat(512)+'\n~~~',
  ...Array.from({length:120},(_,i)=>'Row item '+i+' '+('Task item '.repeat(8))),
  '## Last page',
  'Document complete.',
].join('\n\n');
const server=previewFixture({[name]:text});
const {page,browser,click,visible,gone,screen}=await workspace(server);
const menu='button[aria-label="'+labels['files.fileActions']+'"]';
let stage='open rmd';
try {
  const external=await monitorExternal(page);
  await page.evaluateOnNewDocument(()=>{
    window.printCalls=0;
    window.print=()=>{window.printCalls++;};
  });
  await page.setViewport(mobile);
  await page.goto(base+'/files?branch=main&file='+name,{waitUntil:'domcontentloaded'});
  await page.waitForFunction(()=>document.querySelector('.repository-file-content')?.innerText.includes('Server preview only'));
  await click(menu);
  await visible('[data-print-markdown]');
  await screen('print-menu-mobile');
  await click('[data-print-markdown]');
  await gone('[data-print-markdown]');
  stage='full static document, no unsafe attributes';
  await page.waitForFunction(()=>window.printCalls===1);
  assert.equal(await page.$$eval('.repository-print',items=>items.length),1);
  assert.equal(await page.$('.repository-print :is(img,script,iframe,style,video,object,embed,[src],[href],[onerror],[style])'),null);
  assert.ok((await page.$eval('.repository-print',el=>el.textContent)).includes('<script>window.previewAttack++</script>'));
  assert.equal(await page.$eval('.repository-print h1',el=>el.textContent),'Handbook first page');
  assert.equal(await page.$eval('.repository-print th',el=>el.textContent),'First column');
  assert.equal(await page.$eval('.repository-print code',el=>el.textContent.trim().length),1045);
  await page.emulateMediaType('print');
  await visible('.repository-print');
  assert.equal(await page.$eval('.repository-files',el=>el.getClientRects().length),0);
  assert.ok(await page.$eval('.repository-print',el=>el.scrollWidth<=el.clientWidth));
  assert.deepEqual(external,[]);
  assert.equal(await page.evaluate(()=>window.previewAttack),0);
  stage='real multi-page PDF';
  const pdf=Buffer.from(await page.pdf({format:'A4',margin:{top:'14mm',bottom:'14mm',left:'14mm',right:'14mm'}}));
  if(process.env.GITHOME_SCREENSHOTS)writeFileSync(process.env.GITHOME_SCREENSHOTS+'/handbook-'+language+'.pdf',pdf);
  assert.ok(pdf.toString('latin1').match(/\/Type\s*\/Page\b/g)?.length>=3);
  const extracted=spawnSync('pdftotext',['-','-'],{input:pdf,encoding:'utf8'});
  if(!extracted.error){
    assert.equal(extracted.status,0);
    assert.ok(extracted.stdout.includes('Handbook first page'));
    assert.ok(extracted.stdout.includes('Document complete.'));
    assert.ok(!extracted.stdout.includes('Server preview only'));
    assert.ok(extracted.stdout.includes('Map caption'));
  }
  await page.evaluate(()=>window.dispatchEvent(new Event('afterprint')));
  await page.emulateMediaType('screen');
  assert.equal(await page.$('.repository-print'),null);
  await visible(menu);
  assert.deepEqual(external,[]);
  assert.deepEqual(server.errors,[]);
  console.log('Markdown print, full PDF, cleanup, no active HTML or external requests',language);
}catch(error){
  console.error(stage,server.errors,await page.evaluate(()=>document.body.innerText.slice(-390)));
  await screen('print-failure');
  throw error;
}finally{await browser.close();}
