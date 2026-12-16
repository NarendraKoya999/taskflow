import { stagingHandler } from '../relay.mjs';
export default stagingHandler('waitlist');
export const config = {
  path: '/api/waitlist',
  rateLimit: {windowLimit:3, windowSize:60, aggregateBy:['ip','domain']}
};
