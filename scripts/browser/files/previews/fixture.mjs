import { host, projectId } from '../../discussion/fixture.mjs';
import {createActivityFixture} from '../activity/fixture.mjs';

const repo='/api/v4/projects/'+projectId+'/repository';
export function previewFixture(files){
  const fallback=createActivityFixture();
  const server={
    errors:fallback.errors,
    async handle(req){
      const path=new URL(req.url()).pathname.replace('/git-proxy/'+host,'');
      const send=(body)=>req.respond({status:200,contentType:'application/json',body:JSON.stringify(body)});
      if(path===repo+'/tree') return send(Object.keys(files).map((name)=>({name,path:name,type:'blob'})));
      if(path==='/api/v4/markdown') return send({html:'<p>Server preview only</p>'});
      if(path.startsWith(repo+'/files/')&&path.endsWith('/raw')){
        const name=decodeURIComponent(path.slice((repo+'/files/').length,-4));
        if(name in files)return req.respond({status:200,contentType:'text/plain',body:files[name]});
      }
      return fallback.handle(req);
    },
  };
  return server;
}

export async function monitorExternal(page){
  const external=[];
  page.on('request',(req)=>{if(req.url().includes('untrusted.invalid'))external.push(req.url());});
  await page.evaluateOnNewDocument(()=>{window.previewAttack=0;});
  return external;
}
