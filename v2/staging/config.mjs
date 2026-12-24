// Reserved .invalid origins are deliberate. No real target is approved or
// configurable through the shell. A later reviewed code change must pin it.
export const FIXTURE=Object.freeze({
 mode:'staging-fixture',
 siteOrigin:'https://stage.taskflow-v2.invalid',
 apiOrigin:'https://api.taskflow-v2.invalid',
 publicKey:'sb_publishable_taskflow_v2_staging_fixture'
});
export function assertFixtureOrigin(origin){
 if(origin!==FIXTURE.siteOrigin)throw Error('Unapproved staging origin.');
}
export function validateFixture(config,observedOrigin){
 assertFixtureOrigin(observedOrigin);
 if(!config||Object.getPrototypeOf(config)!==Object.prototype||Object.keys(config).sort().join(',')!==Object.keys(FIXTURE).sort().join(',')||Object.keys(FIXTURE).some(k=>config[k]!==FIXTURE[k]))throw Error('Unapproved staging configuration.');
 return FIXTURE;
}
export function fixtureApiFetch(config,observedOrigin,fetchImpl=globalThis.fetch){
 const pin=validateFixture(config,observedOrigin);
 return (input,init={})=>{
  const url=new URL(typeof input==='string'||input instanceof URL?input:input.url);
  if(url.origin!==pin.apiOrigin||url.username||url.password||url.hash)throw Error('Blocked unapproved API destination.');
  // Fail instead of following a redirect across origins. Never attach ambient cookies.
  return fetchImpl(input,{...init,redirect:'error',credentials:'omit',referrerPolicy:'no-referrer'});
 };
}
