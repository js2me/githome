import assert from 'node:assert/strict';
import { mkdtempSync, readFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

export async function downloads(browser) {
  const transport=await browser.target().createCDPSession();
  const directory=mkdtempSync(join(tmpdir(),'githome-downloads-'));
  const close=()=>rmSync(directory,{recursive:true,force:true});
  try {
    await transport.send('Browser.setDownloadBehavior',{behavior:'allow',downloadPath:directory,eventsEnabled:true});
    return {
      close,
      async verify(trigger,name,body){
        const saved=Promise.withResolvers();
        const timer=setTimeout(()=>saved.reject(new Error('Download timed out: '+name)),12000);
        const finished=({state})=>{
          if(state==='completed') saved.resolve();
          if(state==='canceled') saved.reject(new Error('Download canceled: '+name));
        };
        transport.on('Browser.downloadProgress',finished);
        try {
          await Promise.all([trigger(),saved.promise]);
          assert.deepEqual(readFileSync(join(directory,name)),Buffer.from(body));
        } finally {
          clearTimeout(timer);
          transport.off('Browser.downloadProgress',finished);
        }
      }
    };
  } catch(error) {
    close();
    throw error;
  }
}
