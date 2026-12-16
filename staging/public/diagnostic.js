const testButton=document.querySelector('#diagnostic');
testButton.onclick=async()=>{
 testButton.disabled=true;
 const output=document.querySelector('#connection');
 output.textContent='Checking connection…';
 try{
  const res=await fetch('/api/contact',{method:'POST',headers:{'Content-Type':'application/json'},body:'{}',credentials:'omit',redirect:'error',signal:AbortSignal.timeout(18000)});
  output.textContent=res.status===400&&(await res.json()).success===false?'Connected. The server rejected the empty test as expected.':'Connection check returned HTTP '+res.status+'.';
 }catch(e){output.textContent='Connection check failed ('+e.name+').'}
};
