import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import puppeteer from 'puppeteer-core';
import { host, projectId } from '../../discussion/fixture.mjs';
import { mockProxy } from '../../mock-proxy.mjs';

export const language=process.env.TEST_LANGUAGE??'en';
export const labels=JSON.parse(readFileSync(new URL('../../../../src/shared/lib/i18n/locales/'+language+'.json',import.meta.url),'utf8'));
export const base=(process.env.BASE??'http://localhost:1420')+'/repository/'+projectId;
export const desktop={width:1340,height:850,hasTouch:true};
export const mobile={width:320,height:690,hasTouch:true};

export async function workspace(server) {
  const browser=await puppeteer.launch({
    executablePath:process.env.CHROME_PATH??'/usr/bin/google-chrome',
    args:['--no-sandbox','--disable-dev-shm-usage'],
  });
  try {
    const page=await browser.newPage();
    page.setDefaultTimeout(12000);
    page.on('pageerror',(error)=>server.errors.push(error.stack??error.message));
    await page.setViewport(desktop);
    if(language==='fr')await page.emulateMediaFeatures([{name:'prefers-color-scheme',value:'dark'}]);
    await page.evaluateOnNewDocument((host,language)=>{
      if(window!==window.top)return;
      const account={id:'files',provider:'gitlab',gitToken:'fixture',gitlabUrl:'https://'+host};
      localStorage.setItem('githome.language',language);
      localStorage.setItem('githome:connections',JSON.stringify({activeId:account.id,items:[account]}));
      window.copied=[];
      Object.defineProperty(navigator,'clipboard',{value:{writeText:async(value)=>window.copied.push(value)}});
    },host,language);
    await mockProxy(page,'*/git-proxy/'+host+'/*',server.handle);
    return {
      page,browser,
      click:(selector)=>page.locator(selector).click(),
      fill:(selector,text)=>page.locator(selector).fill(text),
      visible:(selector)=>page.waitForSelector(selector,{visible:true}),
      gone:(selector)=>page.waitForSelector(selector,{hidden:true}),
      value:(selector)=>page.$eval(selector,(el)=>el.value),
      text:(selector)=>page.$eval(selector,(el)=>el.textContent),
      href:(selector)=>page.$eval(selector,(el)=>el.href),
      fits:async(selector)=>assert.ok(await page.$eval(selector,(el)=>{
        const rect=el.getBoundingClientRect();
        return rect.left>=0&&rect.right<=innerWidth&&el.scrollWidth<=el.clientWidth;
      }),selector+' fits'),
      screen:async(name)=>{
        if(process.env.GITHOME_SCREENSHOTS)await page.screenshot({path:process.env.GITHOME_SCREENSHOTS+'/'+name+'-'+language+'.webp'});
      },
    };
  } catch(error) {
    await browser.close();
    throw error;
  }
}
