import { host,projectId } from '../../discussion/fixture.mjs';
import { createActivityFixture,file } from '../activity/fixture.mjs';

export const sha='abc1'.repeat(10);
export const author='d'.repeat(40);
export const parent='b'.repeat(40);
export const previous='src/session state.ts';
export const content=Array.from({length:119},(_,index)=>
  index===5?'<span>literal</span>':index===6?'':index===7?'  // '+('long line '.repeat(23)):'const key'+(index+1)+' = '+index+';').join('\r\n')+'\r\n';
const repo='/api/v4/projects/'+projectId+'/repository';
const now=new Date().toISOString();
const owner={
  sha:author,title:'Persist a session across reloads',parentSha:parent,
  authorName:'Leo Jansen',committedDate:now,
};
const older={
  sha:'c'.repeat(40),title:'Initial session helper',parentSha:null,
  authorName:'Alexandra García',committedDate:'2021-03-14T15:00:00Z',
};

export function blameFixture(){
  const fallback=createActivityFixture();
  const server={
    errors:fallback.errors,
    pages:[],
    rest:[],
    failNext:false,
    mode:'current',
    async handle(req){
      const url=new URL(req.url());
      const path=url.pathname.replace('/git-proxy/'+host,'');
      const params=Object.fromEntries(url.searchParams);
      const send=(data)=>req.respond({status:200,contentType:'application/json',body:JSON.stringify(data)});
      if(path===repo+'/tree'&&params.ref===parent){
        return send(params.path==='src'?
          [{name:'session state.ts',path:previous,type:'blob'}]:[{name:'src',path:'src',type:'tree'}]);
      }
      if(path.startsWith(repo+'/files/')&&path.endsWith('/raw')){
        const earlier=path.includes(encodeURIComponent(previous));
        if(earlier&&params.ref!==parent)server.errors.push('Wrong revision for the previous path');
        return req.respond({
          status:200,contentType:'text/plain',
          headers:{'X-Gitlab-Commit-Id':earlier?parent:sha},
          body:earlier?'export const key = "initial";\n':content,
        });
      }
      if(path===repo+'/files/'+file+'/blame'){
        server.rest.push(params);
        const lines=content.split(/\r?\n/).slice(Number(params['range[start]'])-1,Number(params['range[end]']));
        return send([{commit:{id:author,message:'Plain text title\n\nFull body',author_name:'Leo Jansen',committed_date:now,parent_ids:[parent]},lines}]);
      }
      if(path==='/api/graphql'){
        const {query,variables}=JSON.parse(req.postData());
        if(!query.includes('FileBlame'))return fallback.handle(req);
        server.pages.push(variables);
        if(server.mode==='legacy')return send({errors:[{message:'Unknown field',extensions:{code:'undefinedField'}}]});
        if(server.failNext){
          server.failNext=false;
          return req.respond({status:503,contentType:'application/json',body:'{}'});
        }
        const {from,to,ignore,detect}=variables;
        const earlier=variables.path===previous;
        if(variables.ref!==(earlier?parent:sha)) server.errors.push('Mutable or incorrect revision');
        if(to-from>99)server.errors.push('Too many lines');
        const recent=earlier||ignore?0:Math.min(to-from+1,3);
        const groups=[];
        if(recent)groups.push({lineno:from,span:recent,commit:owner,previousPath:previous});
        if(from+recent<=to)groups.push({lineno:from+recent,span:to-from+1-recent,commit:older,previousPath:null});
        return send({data:{project:{repository:{
          blobs:{nodes:[{path:variables.path,blame:{groups}}]},
          ...(detect&&{ignored:{nodes:[{path:'.git-blame-ignore-revs'}]}}),
        }}}});
      }
      return fallback.handle(req);
    },
  };
  return server;
}
