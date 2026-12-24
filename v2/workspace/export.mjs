// Owner-scoped data portability; no credentials, profile fields or service keys.
import {z} from 'zod';
const uuid=z.uuid();
const timestamp=z.string().min(1).max(80);
const common={id:uuid,owner_id:uuid,created_at:timestamp,updated_at:timestamp};
const project=z.object({...common,name:z.string().min(1).max(100)});
const task=z.object({...common,title:z.string().min(1).max(100),project_id:uuid.nullable(),status:z.enum(['todo','in_progress','done']),priority:z.enum(['low','medium','high']),due_date:z.iso.date().nullable()});
async function collect(read,schema,owner){
 const rows=[],seen=new Set();
 for(let page=0;page<100;page++){
  const batch=await read(page);
  if(!Array.isArray(batch)||batch.length>100)throw Error('Invalid export response.');
  for(const raw of batch){
   const {owner_id,...record}=schema.parse(raw);
   if(owner_id!==owner||seen.has(record.id))throw Error('Invalid export ownership or duplicate record.');
   seen.add(record.id);rows.push(record);
  }
  if(batch.length<100)return rows;
 }
 throw Error('Export exceeds the safe local limit.');
}
// Pages are individually authorized by the adapter; not a transactional snapshot.
export async function exportWorkspace(service,ownerId){
 const owner=uuid.parse(ownerId);
 const projects=await collect(n=>service.listProjects(n),project,owner);
 const tasks=await collect(n=>service.listTasks(n),task,owner);
 return {format:'taskflow-workspace',version:1,exported_at:new Date().toISOString(),projects,tasks};
}
