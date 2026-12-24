import {serve} from '../ui/serve.mjs';
// Deliberately local only; no hosted fallback, no public auth fixtures or deployment script.
const server=await serve({unified:true});
console.log(`Unified local TaskFlow: http://127.0.0.1:${server.address().port}`);
