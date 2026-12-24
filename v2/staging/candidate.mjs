// Offline design validator only. This does NOT authorize a project or build.
const existingRefs=new Set(['kdqirzeoadjfyairdous','trmbwyumdxbkqjpkbfsh']);
export function checkCandidate({siteOrigin,apiOrigin,publicKey}={}){
 if(typeof siteOrigin!=='string'||!/^https:\/\/taskflow-v2-[a-z0-9](?:[a-z0-9-]{0,42}[a-z0-9])?\.netlify\.app$/.test(siteOrigin))throw Error('A distinct dedicated V2 HTTPS site name is required.');
 const match=typeof apiOrigin==='string'&&/^https:\/\/([a-z0-9]{20})\.supabase\.co$/.exec(apiOrigin);
 if(!match||existingRefs.has(match[1]))throw Error('A distinct new V2 Supabase project is required.');
 if(typeof publicKey!=='string'||!/^sb_publishable_[A-Za-z0-9_-]{12,256}$/.test(publicKey))throw Error('Only a publishable key is eligible.');
 // Shape checks are NOT proof of ownership, permissions, or correct project key.
 return {siteOrigin,apiOrigin};
}
