import { z } from 'zod';

const uuid = z.uuid();
const title = z.string().trim().min(1).max(100);
const status = z.enum(['todo', 'in_progress', 'done']);
const priority = z.enum(['low', 'medium', 'high']);
const dueDate = z.iso.date().nullable();
const taskFields = { title, project_id: uuid.nullable(), status, priority, due_date: dueDate };
const taskCreate = z.strictObject({ id: uuid, title, project_id: taskFields.project_id.default(null), status: status.default('todo'), priority: priority.default('medium'), due_date: dueDate.default(null) });
const taskUpdate = z.strictObject(taskFields).partial().refine(x => Object.keys(x).length > 0);
const projectCreate = z.strictObject({ id: uuid, name: title });
const projectUpdate = z.strictObject({ name: title });
const columns = { projects: 'id,owner_id,name,created_at,updated_at', tasks: 'id,owner_id,project_id,title,status,priority,due_date,created_at,updated_at' };
const failure = () => new Error('Workspace request failed or could not be confirmed. Refresh before retrying.');
const sessionFailure = () => new Error('Workspace session changed or is unavailable. Sign in again.');

// The caller supplies a verified account ID when opening the workspace. Each operation
// pins the exact JWT verified by Auth; never uses a service key or a mutable auth client
// for REST. DB grants and RLS remain authoritative. No automatic retries/upserts.
export function createOwnerScopedWorkspaceService(authClient, ownerId, makePinnedClient) {
  const owner = uuid.parse(ownerId);
  async function run(table, operation, many = false) {
    const { data: sessionData, error: sessionError } = await authClient.auth.getSession();
    const token = sessionData?.session?.access_token;
    if (sessionError || !token) throw sessionFailure();
    const { data: identity, error: identityError } = await authClient.auth.getUser(token);
    if (identityError || identity?.user?.id !== owner || !identity.user.email_confirmed_at) throw sessionFailure();
    // SDK client with external accessToken callback, no auth storage/session mutation.
    const client = makePinnedClient(token);
    const { data, error } = await operation(client.from(table), columns[table]);
    const { data: after, error: afterError } = await authClient.auth.getSession();
    if (afterError || after?.session?.user?.id !== owner) throw sessionFailure();
    if (error || !Array.isArray(data) || (!many && data.length !== 1) || data.some(row => row?.owner_id !== owner)) throw failure();
    return many ? data : data[0];
  }
  const list = (table, page = 0) => {
    if (!Number.isSafeInteger(page) || page < 0 || page > 10000) throw new Error('Invalid workspace page.');
    const start = page * 100;
    return run(table, (q,c) => q.select(c).eq('owner_id',owner).order('created_at',{ascending:true}).order('id',{ascending:true}).range(start,start + 99), true);
  };
  const create = (table, input) => run(table, (q,c) => q.insert(input).select(c));
  const edit = (table,id,input) => run(table,(q,c)=>q.update(input).eq('id',id).eq('owner_id',owner).select(c));
  const remove = (table,id) => run(table,(q,c)=>q.delete().eq('id',id).eq('owner_id',owner).select(c));
  return Object.freeze({
    listProjects: page => list('projects',page), listTasks: page => list('tasks',page),
    createProject: input => create('projects',projectCreate.parse(input)),
    updateProject: (id,input) => edit('projects',uuid.parse(id),projectUpdate.parse(input)),
    deleteProject: id => remove('projects',uuid.parse(id)),
    createTask: input => create('tasks',taskCreate.parse(input)),
    updateTask: (id,input) => edit('tasks',uuid.parse(id),taskUpdate.parse(input)),
    deleteTask: id => remove('tasks',uuid.parse(id)),
  });
}
