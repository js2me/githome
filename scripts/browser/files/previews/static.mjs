import assert from 'node:assert/strict';
import {workspace,base,labels,desktop,mobile,language} from '../support/workspace.mjs';
import {previewFixture,monitorExternal} from './fixture.mjs';

const files={
  'GitLab.OpenAPI.YML':`openapi: 3.1.0
info:
  title: Orders
  version: "1.2"
servers:
  - url: https://untrusted.invalid/api
paths:
  /orders/{id}:
    get:
      summary: Order details
      operationId: getOrder
      description: '<img src="https://untrusted.invalid/order" onerror="window.previewAttack++">'
      parameters:
        - $ref: '#/components/parameters/ID'
      responses:
        '200':
          description: Success
          content:
            application/json:
              schema:
                $ref: '#/components/schemas/Order'
        '404':
          $ref: 'https://untrusted.invalid/response'
    delete:
      summary: Cancel order
      responses:
        '204':
          description: Deleted
  /orders:
    post:
      summary: Place an order
      operationId: createOrder
      requestBody:
        content:
          application/json:
            schema:
              $ref: '#/components/schemas/Order'
      responses:
        '201':
          description: Created
components:
  parameters:
    ID:
      name: orderId
      in: path
      description: Unique identifier
      required: true
      schema:
        type: integer
        format: int64`,
  'sample.ipynb':JSON.stringify({nbformat:4,metadata:{kernelspec:{display_name:'Python 3'}},cells:[
    {cell_type:'markdown',source:['# Revenue\n','**Weekly** summary\n','![Hidden](https://untrusted.invalid/notebook)\n','<script>window.previewAttack++</script>']},
    {cell_type:'code',execution_count:7,source:['orders = [36, 12]\n','print(sum(orders))'],outputs:[
      {output_type:'stream',text:['48\n']},
      {output_type:'display_data',data:{'text/html':'<img src=https://untrusted.invalid/other onerror=window.previewAttack++>'}},
      {output_type:'display_data',data:{'application/javascript':'window.previewAttack++','text/plain':['Fallback text']}},
      {output_type:'error',traceback:['\x1b[31mExample error\x1b[0m']},
    ]},
    {cell_type:'raw',source:'<b>No HTML injection</b>'},
  ]},null,2),
  'route.geojson':JSON.stringify({type:'FeatureCollection',features:[
    {type:'Feature',geometry:{type:'Polygon',coordinates:[[[13.1,52],[13.5,52],[13.55,52.17],[13.24,52.25],[13.1,52.18],[13.1,52]]]},properties:{name:'Region',district:'South'}},
    {type:'Feature',geometry:{type:'LineString',coordinates:[[13.12,52.06],[13.2,52.2],[13.43,52.12]]},properties:{name:'Route',district:'West'}},
    {type:'Feature',geometry:{type:'MultiPoint',coordinates:[[13.12,52.06],[13.43,52.12]]},properties:{name:'Stops',count:2,content:'<img src=https://untrusted.invalid/map>'}},
  ]}),
  'flow.mermaid':'flowchart LR\n Start --> Preview --> Done',
  'invalid-swagger.json':'{ "swagger": ',
};
const server=previewFixture(files);
const {page,browser,visible,click,fill,gone,screen,text,fits}=await workspace(server);
const open=async(name,query='')=>{
  await page.goto(base+'/files?branch=main&file='+name+query,{waitUntil:'domcontentloaded'});
};
const api='[data-preview-api]';
const operation=api+' details';
const notebook='[data-preview-notebook]';
const geo='[data-preview-geojson]';
const menu='button[aria-label="'+labels['files.fileActions']+'"]';
const line='[data-source-line="1"]';
const staticRoot='.repository-static-preview';
const clean=async()=>{
  assert.equal(await page.evaluate(()=>window.previewAttack),0);
  assert.equal(await page.$(staticRoot+' :is(script,iframe,style,object,embed,[href],[onerror],[onclick],img[src^=http])'),null);
};
let stage='setup';
try{
  const external=await monitorExternal(page);
  stage='OpenAPI paths, local schema, filters and request body';
  await open('GitLab.OpenAPI.YML','&displayOperationId=true');
  await visible(operation);
  assert.equal((await page.$$(operation)).length,3);
  assert.ok((await text(operation+' summary')).includes('getOrder'));
  await click(operation+' summary');
  await visible(operation+' h3');
  assert.ok((await text(operation)).includes('orderId'));
  assert.ok((await text(operation)).includes('Success'));
  await screen('openapi');
  await clean();
  await fill(api+' input','createOrder');
  assert.equal((await page.$$(operation)).length,1);
  await click(operation+' summary');
  await visible(operation+' h3');
  assert.ok((await text(operation)).includes('application/json'));
  await page.setViewport(mobile);
  await fits(staticRoot);
  await fits(operation);
  await screen('openapi-mobile');
  await page.focus(api+' input');
  await page.keyboard.down('Control');
  await page.keyboard.press('a');
  await page.keyboard.up('Control');
  await page.keyboard.press('Backspace');
  assert.equal((await page.$$(operation)).length,3);
  await page.select(api+' select','DELETE');
  assert.equal((await page.$$(operation)).length,1);
  assert.ok((await text(operation)).includes('DELETE'));
  stage='Jupyter source toggle and inert notebook outputs';
  await open('sample.ipynb');
  await visible(notebook+' h1');
  assert.equal(await text(notebook+' h1'),'Revenue');
  assert.ok((await text(notebook)).includes('Fallback text'));
  assert.ok((await text(notebook)).includes(labels['preview.hidden']));
  assert.ok((await text(notebook)).includes('Example error'));
  assert.equal(await page.$(notebook+' b'),null);
  await fits(staticRoot);
  await clean();
  await screen('notebook-mobile');
  await click(menu);
  await click('.repository-file-menu button:first-child');
  await visible(line);
  await gone(notebook);
  await click(menu);
  await click('.repository-file-menu button:first-child');
  await visible(notebook);
  stage='line links open the actual source';
  await open('sample.ipynb','&lines=L1-3');
  await visible(line);
  assert.equal(await page.$(notebook),null);
  stage='offline GeoJSON keyboard feature selection';
  await open('route.geojson');
  await visible(geo+' svg path');
  await page.$eval(geo+' svg g:nth-child(2)',node=>node.focus());
  await page.keyboard.press('Enter');
  assert.ok((await text(geo+' dl')).includes('West'));
  await page.select(geo+' select','2');
  assert.ok((await text(geo+' dl')).includes('Stops'));
  await fits(staticRoot);
  await screen('geojson-mobile');
  await clean();
  await page.setViewport(desktop);
  await screen('geojson');
  await click('.repository-preview-toggle');
  await visible(line);
  await gone(geo);
  await click('.repository-preview-toggle');
  await visible(geo);
  stage='sandboxed Mermaid';
  await open('flow.mermaid');
  await visible('[data-preview-mermaid] img.markdown-mermaid-diagram');
  await screen('standalone-mermaid');
  await clean();
  stage='invalid preview offers source';
  await open('invalid-swagger.json');
  await click('[data-preview-error] button');
  await visible(line);
  assert.deepEqual(external,[]);
  assert.deepEqual(server.errors,[]);
  console.log('OpenAPI, Jupyter, GeoJSON, Mermaid, raw source and invalid data passed',language);
}catch(error){
  console.error(stage,server.errors.slice(0,2),await page.evaluate(()=>document.body.innerText.slice(-880)));
  await screen('preview-failure');
  throw error;
}finally{await browser.close();}
