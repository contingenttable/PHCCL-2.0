/* The machine-readable description of /api/v1 (served at /api/v1/openapi.json). Keep in step with ROUTES in v1.js; tests/api-v1.test.js checks it. */
const q=(name,description,schema={type:'string'})=>({name,in:'query',description,schema}),p=(name,description)=>({name,in:'path',required:true,description,schema:{type:'string'}});
const page=[q('limit','Items per page',{type:'integer',minimum:1,maximum:100,default:20}),q('cursor','next_cursor of the previous page')];
const get=(summary,parameters=[],codes=[])=>({get:{summary,parameters,responses:{200:{description:'OK',content:{'application/json':{schema:{type:'object'}}}},...Object.fromEntries([...codes,400,429,503].map(c=>[c,{$ref:'#/components/responses/Error'}]))}}});
export const spec=origin=>({openapi:'3.1.0',info:{title:'PHCCL public score API',version:'1.0.0',description:'Read-only scores of the Patna High Court Cricket League. No key needed. Only published matches are visible.'},
 servers:[{url:origin+'/api/v1'}],
 paths:{
  '/matches':get('Matches, newest change first',[q('status','live, completed or upcoming',{type:'string',enum:['live','completed','upcoming']}),q('tournament','Exact tournament name'),q('team','Exact team name'),...page]),
  '/matches/{id}':get('Full scorecard of one match',[p('id','Match id')],[404]),
  '/matches/{id}/commentary':get('Last 40 balls of each innings',[p('id','Match id')],[404]),
  '/schedule':get('Published fixtures that have not started',page),
  '/tournaments':get('Tournaments with teams and match counts'),
  '/tournaments/{name}/standings':get('Points table, one per group',[p('name','Tournament name, URL-encoded')],[404]),
  '/players':get('Season batting and bowling totals',[q('q','Part of a name'),q('team','Exact team name'),...page]),
  '/reports':get('Approved match reports, newest first',page),
  '/reports/{id}':get('Approved report of one match',[p('id','Match id')],[404]),
  '/archives':get('Finished seasons'),
  '/archives/{id}':get('One archived season with final tables and leaders',[p('id','Archive id')],[404]),
 },
 components:{responses:{Error:{description:'Error',content:{'application/json':{schema:{type:'object',properties:{error:{type:'object',properties:{code:{type:'string'},message:{type:'string'}}}}}}}}}}});
