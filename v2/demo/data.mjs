// Independent, per-tab fictional demonstration. No API, storage or real authentication.
const date=(offset)=>{const d=new Date();d.setDate(d.getDate()+offset);return [d.getFullYear(),String(d.getMonth()+1).padStart(2,'0'),String(d.getDate()).padStart(2,'0')].join('-');};
export function createDemoConnection(){
 let records=null;
 const read=(table)=>{if(!records)throw Error('Demo closed');return records[table];};
 const service={
  listProjects:async page=>read('projects').slice(page*100,page*100+100).map(row=>({...row})),
  listTasks:async page=>read('tasks').slice(page*100,page*100+100).map(row=>({...row}))
 };
 for(const [singular,table] of [['Project','projects'],['Task','tasks']]){
  service['create'+singular]=async value=>{const rows=read(table);if(rows.length>=200||rows.some(r=>r.id===value.id))throw Error('Demo limit');rows.push({...value});};
  service['update'+singular]=async(id,patch)=>{const row=read(table).find(r=>r.id===id);if(!row)throw Error('Not found');Object.assign(row,patch);};
  service['delete'+singular]=async id=>{const rows=read(table);const n=rows.findIndex(r=>r.id===id);if(n<0||(table==='projects'&&read('tasks').some(t=>t.project_id===id)))throw Error('Cannot delete');rows.splice(n,1);};
 }
 return Object.freeze({
  async startDemo(){
   const projects=['Studio A','Studio B','Studio C'].map(name=>({id:crypto.randomUUID(),name}));
   const tasks=[
    ['Fix mobile navigation',0,'todo','high',-1],
    ['Prepare website brief',0,'todo','high',0],
    ['Review homepage content',1,'in_progress','medium',0],
    ['Prepare invoice draft',1,'todo','medium',1],
    ['Test landing page',2,'done','low',3]
   ].map(([title,p,status,priority,offset])=>({id:crypto.randomUUID(),title,project_id:projects[p].id,status,priority,due_date:date(offset)}));
   records={projects,tasks};return {id:'fictional-demo',service};
  },
  async signOut(){records=null;}
 });
}
