import { stagingHandler } from '../relay.mjs';
export default stagingHandler('contact');
export const config = {
  path: '/api/contact',
  rateLimit: {windowLimit:2, windowSize:60, aggregateBy:['ip','domain']}
};
