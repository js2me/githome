import { host, projectId } from '../../discussion/fixture.mjs';
import { createActivityFixture } from '../activity/fixture.mjs';

export const folder='build tools #1';
export const sha='abc1'.repeat(10);
export const body=Buffer.from([80,75,3,4,0,128,194,127]);
const repo='/api/v4/projects/'+projectId+'/repository';

export function folderFixture(){
  const fallback=createActivityFixture();
  const server={
    errors:fallback.errors,
    archives:[],
    history:[],
    moved:false,
    invalid:false,
    async handle(req) {
      const url=new URL(req.url());
      const path=url.pathname.replace('/git-proxy/'+host,'');
      const query=Object.fromEntries(url.searchParams);
      if(path===repo+'/tree'){
        const changed=server.moved&&query.ref===sha;
        return req.respond({
          status:200,contentType:'application/json',
          body:JSON.stringify([{id:(changed?'b':'a').repeat(40),name:folder,path:folder,type:'tree'}]),
        });
      }
      if(path===repo+'/commits') server.history.push(query);
      if(path.startsWith(repo+'/archive.')){
        server.archives.push([path.slice(repo.length+9),query]);
        if(server.invalid) return req.respond({status:200,contentType:'text/html',body:'<html>Sign in</html>'});
        return req.respond({status:200,contentType:'application/octet-stream',body});
      }
      return fallback.handle(req);
    }
  };
  return server;
}
