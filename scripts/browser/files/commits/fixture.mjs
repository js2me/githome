import { host, projectId } from '../../discussion/fixture.mjs';
import { createActivityFixture, file } from '../activity/fixture.mjs';

export const sha = '6d0fbb30'.repeat(5);
export const parent = 'e67b54a1'.repeat(5);
export const saved = '00f2ff10'.repeat(5);
export const merge = 'abc41c53'.repeat(5);
export const newBranch = 'feature/from-commit+2026';
export const branch = 'release/2026.12';
export const tag = 'release/stable+2026.12';
export const diffBody = 'diff --git a/session.ts b/session.ts\n@@ -1 +1 @@\n-old\n+new\n';
export const patchBody = 'From '+sha+' Mon Sep 17 00:00:00 2001\nSubject: [PATCH] Session\n\n'+diffBody;
export const project = '/api/v4/projects/' + projectId;
export const repo = project + '/repository';
const baseCommit = {
  id: sha,
  short_id: sha.slice(0,8),
  title: 'Keep session state when switching workspaces',
  author_name: 'Sofia Wu',
  author_email: 'sofia@example.test',
  committed_date: '2026-12-24T18:12:03.000Z',
  parent_ids: [parent],
  stats: { additions: 1, deletions: 2 },
  last_pipeline: { id: 704, status: 'success' },
};
baseCommit.message = baseCommit.title + '\n\nRead the saved workspace before restoring the session.';
const older = {
  ...baseCommit,
  id: parent,
  short_id: parent.slice(0,8),
  title: 'Update session storage adapter',
  committed_date: '2026-12-20T11:56:00.000Z',
  parent_ids: [],
  message:'Update session storage adapter',
};
const changes = [
  {
    old_path: file, new_path: file, new_file:false, deleted_file:false, renamed_file:false,
    diff:'@@ -1 +1 @@\n-const session = loadSession();\n+const session = loadSession(workspace);\n',
  },
  {
    old_path:'legacy.ts',new_path:'legacy.ts',deleted_file:true,renamed_file:false,new_file:false,
    diff:'@@ -1 +0,0 @@\n-export const legacy = true;\n',
  },
];
const send = (request, data, status = 200, headers = {}) =>
  request.respond({status,contentType:'application/json',body: JSON.stringify(data), headers});

export function commitFixture() {
  const fallback = createActivityFixture();
  const server = {
    errors:fallback.errors,
    queries:[],
    writes:[],
    patches:[],
    refs:[],
    reads:0,
    head:parent,
    deny:false,
    conflict:false,
    archived:false,
    created:[],
    branchResponse:Promise.withResolvers(),
    version:'19.7.0-ee',
    async handle(req){
      const url=new URL(req.url());
      const path=url.pathname.replace('/git-proxy/'+host,'');
      const query=Object.fromEntries(url.searchParams);
      const target = {name:branch,can_push:!server.deny,default:false,protected:false,commit:{...older,id:server.head}};
      if(path==='/api/v4/version')return send(req,{version:server.version});
      if(path===project)return send(req,{
        id:projectId, name:'Session', path_with_namespace:'team/session',
        web_url:'https://'+host+'/team/session',default_branch:'main',
        permissions:{project_access:{access_level:30}},archived:server.archived,
      });
      if(path===repo+'/branches'&&req.method()==='POST'){
        const data=JSON.parse(req.postData());
        server.created.push(data);
        await server.branchResponse.promise;
        return send(req,{name:data.branch,commit:{...baseCommit,id:data.ref}},201);
      }
      if(path===repo+'/branches')
        return send(req,[{name:'main',default:true,protected:true,can_push:false,commit:baseCommit},target,
          ...server.created.map(({branch,ref})=>({name:branch,commit:{...baseCommit,id:ref}}))]);
      if(path===repo+'/branches/'+encodeURIComponent(newBranch))
        return server.created.length?send(req,{name:newBranch,commit:{...baseCommit,id:merge}}):send(req,{},404);
      if(path===repo+'/branches/'+encodeURIComponent(branch)){
        server.reads++;
        return send(req,target);
      }
      if(path===repo+'/commits'){
        server.queries.push(query);
        if(query.author && query.page==='1')
          return send(req,[baseCommit],200,{'X-Next-Page':'2'});
        return send(req,query.author?[older]:[baseCommit,older]);
      }
      if(path===repo+'/commits/'+sha)return send(req,baseCommit);
      if(path===repo+'/commits/'+merge)return send(req,{...baseCommit,id:merge,short_id:merge.slice(0,8),parent_ids:[sha,parent]});
      if(path===repo+'/commits/'+parent)return send(req,older);
      if(path===repo+'/commits/'+saved)return send(req,{...baseCommit,id:saved,short_id:saved.slice(0,8)});
      if(path===repo+'/commits/'+sha+'/signature')
        return send(req,{signature_type:'SSH',verification_status:'verified',key:{title:'Developer key'}});
      if(path===repo+'/commits/'+sha+'/refs') {
        server.refs.push(query);
        return query.page==='1'
          ? send(req,[{name:branch,type:'branch'}],200,{'X-Next-Page':'2'})
          : send(req,[{name:tag,type:'tag'}]);
      }
      if(path===repo+'/tags/'+encodeURIComponent(tag))
        return send(req,{name:tag,message:'Signed release tag',created_at:baseCommit.committed_date,protected:false,target:sha,commit:baseCommit});
      if(path===project+'/pipelines' && query.scope==='tags')return send(req,[]);
      if(path.endsWith('/signature'))return send(req,{},404);
      if(path===repo+'/commits/'+sha+'/merge_requests')
        return send(req,[{id:957,iid:28,title:'Preserve state across workspaces',project_id:projectId,state:'merged'}]);
      if(path.startsWith(repo+'/commits/')&&path.endsWith('/merge_requests'))return send(req,[]);
      if(path.startsWith(repo+'/commits/')&&path.endsWith('/discussions')&&req.method()==='GET')return send(req,[]);
      if(path===repo+'/commits/'+sha+'/diff')return send(req,changes);
      if(path.startsWith(repo+'/commits/')&&path.endsWith('/diff'))return send(req,[]);
      if(path.startsWith('/team/session/-/commit/'+sha+'.')){
        server.patches.push(path);
        return req.respond({status:200,contentType:'text/plain',
          body:path.endsWith('.patch')?patchBody:diffBody});
      }
      if(req.method()==='POST'&&path.startsWith(repo+'/commits/'+sha+'/')){
        const operation=path.split('/').at(-1);
        const body=JSON.parse(req.postData());
        server.writes.push({operation,body});
        if (server.conflict) return send(req,{error_code:'conflict',dry_run:'error'},400);
        if(body.dry_run)return send(req,{dry_run:'success'});
        return send(req,{id:saved},201);
      }
      return fallback.handle(req);
    },
  };
  return server;
}
