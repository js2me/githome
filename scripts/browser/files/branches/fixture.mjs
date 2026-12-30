import {host,projectId} from '../../discussion/fixture.mjs';
import {branch,createActivityFixture} from '../activity/fixture.mjs';
const project='/api/v4/projects/'+projectId;
const repo=project+'/repository';
export const head='f'.repeat(40);
export const baseSha='a'.repeat(40);
export const range=baseSha+'..'+head;
const commit=(id)=>({
  id,short_id:id.slice(0,8),title:'Retain session tokens after reload',author_name:'Alexandra García',
  committed_date:'2026-11-16T10:42:00Z',
});
const current={
  name:branch,default:false,protected:true,can_push:false,
  developers_can_push:false,developers_can_merge:true,commit:commit(head),
};
const main={...current,name:'main',default:true,commit:commit(baseSha)};
const rule={
  id:11,name:branch,allow_force_push:false,merge_access_levels:[{access_level:30}],push_access_levels:[{access_level:0}],
};
export function branchFixture(){
  const fallback=createActivityFixture();
  const server={
    errors:fallback.errors,
    counts:[],
    history:[],
    feature:true,
    blocked:false,
    stale:false,
    async handle(req){
      const url=new URL(req.url());
      const path=url.pathname.replace('/git-proxy/'+host,'');
      const params=Object.fromEntries(url.searchParams);
      const send=(data,status=200,headers={})=>req.respond({status,headers,contentType:'application/json',body:JSON.stringify(data)});
      if(path===repo+'/branches')return send([main,current]);
      if(path===repo+'/branches/main')return send(main);
      if(path===repo+'/branches/'+encodeURIComponent(branch))return send(server.stale?main:current);
      if(path===project+'/protected_branches'){
        if(server.blocked)return send({},403);
        return send([
          rule,
          {...rule,id:12,name:'feature/*',inherited:true,code_owner_approval_required:true},
          {...rule,id:13,name:'Feature/*'},
        ]);
      }
      if(path===repo+'/diverging_commits'){
        server.counts.push(params);
        return server.feature?send({ahead:3,behind:2}):send({},404);
      }
      if(path===repo+'/commits'&&params.ref_name?.includes('..')){
        server.history.push(params);
        if(params.ref_name===range){
          if(params.per_page==='100')return send([commit(head)],200,{'X-Next-Page':'2'});
          return send([commit(head),commit('b'.repeat(40)),commit('c'.repeat(40))]);
        }
        if(params.ref_name===head+'..'+baseSha)return send([commit(baseSha)]);
        server.errors.push('Bad range: '+params.ref_name);
      }
      return fallback.handle(req);
    }
  };
  return server;
}
