// No automatic hosted fallback. Only use a disposable V2 local Supabase instance.
export const LOCAL_V2_URL = 'http://127.0.0.1:16421';

function isLocalAnonJwt(key) {
  try {
    const parts = key.split('.');
    if (parts.length !== 3) return false;
    const payload = JSON.parse(atob(parts[1].replace(/-/g, '+').replace(/_/g, '/')));
    // Format guard only; actual JWT authentication takes place on the local server.
    return payload.role === 'anon';
  } catch { return false; }
}

export function validateLocalConfig(url, key) {
  if (url !== LOCAL_V2_URL ||
      typeof key !== 'string' ||
      !(/^sb_publishable_[A-Za-z0-9_-]+$/.test(key) || isLocalAnonJwt(key))) {
    throw new Error('Use the isolated local V2 endpoint and its public/anon key only.');
  }
  return { url, key };
}

// Pass createClient from the installed @supabase/supabase-js SDK.
// Browser composition will supply a per-tab sessionStorage adapter after UI review.
export function createLocalV2Client(createClient, { url, key, storage }) {
  validateLocalConfig(url, key);
  return createClient(url, key, {
    auth: {
      storageKey: 'taskflow-v2-local-auth',
      persistSession: Boolean(storage),
      ...(storage ? { storage } : {}),
      autoRefreshToken: true,
      detectSessionInUrl: false,
      flowType: 'pkce',
    },
  });
}

function authFailure() {
  return new Error('Authentication failed. Check credentials or request a new invitation.');
}

export function createAuthService(client) {
  async function currentUser() {
    const { data, error } = await client.auth.getUser();
    if (error || !data?.user?.id || !data.user.email_confirmed_at) throw authFailure();
    return { id: data.user.id };
  }
  return Object.freeze({
    async signIn(email, password) {
      if (typeof email !== 'string' || !email.trim() ||
          typeof password !== 'string' || !password) throw authFailure();
      const { error } = await client.auth.signInWithPassword({ email: email.trim(), password });
      if (error) throw authFailure();
      try { return await currentUser(); }
      catch (error) {
        await client.auth.signOut({ scope: 'local' });
        throw error;
      }
    },
    currentUser,
    async signOut() {
      const { error } = await client.auth.signOut({ scope: 'local' });
      if (error) throw new Error('Sign out failed. Retry before switching users.');
    },
    // No signup, invite, recovery or admin method until the isolated auth flow is tested.
  });
}
