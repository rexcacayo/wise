import { bridge } from './wise.mjs';
import { mkdtempSync, readFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import assert from 'node:assert/strict';
import { once } from 'node:events';
import { Script } from 'node:vm';
const dir=mkdtempSync(join(tmpdir(),'wise-test-'));
const server=bridge(dir,'tablet','pc');
try{
  server.listen(0,'127.0.0.1');
  await once(server,'listening');
  const base='http://127.0.0.1:'+server.address().port;
  const host='127.0.0.1:18745';
  const {request}=await import('node:http');
  const send=(path,method,who,body,origin)=>new Promise((resolve,reject)=>{
    const req=request(base+'/'+path,{method,headers:{Host:host,Authorization:'Bearer '+who,Origin:origin,'Content-Type':'image/jpeg','Content-Length':body?.length||0}},res=>{
      let data='';res.on('data',d=>data+=d);res.on('end',()=>resolve({status:res.statusCode,text:async()=>data}));
    });
    req.on('error',reject);req.end(body);
  });
  const page=await (await send('','GET','',null,'http://'+host)).text();
  const script=new Script(page.split('<script>')[1].split('</script>')[0]);
  const post=(path,who,body,origin='http://'+host)=>send(path,'POST',who,body,origin);
  const elements={}, opened=[], saved=new Map();
  let live=null;
  const mediaDevices={
    enumerateDevices:async()=>['front','back'].map(deviceId=>({deviceId,kind:'videoinput'})),
    getUserMedia:async({video,audio})=>{
      assert.equal(audio,false);assert.equal(live,null);
      live=video.deviceId?.exact||(video.facingMode.exact==='user'?'front':'back');
      opened.push(live);
      const track={stop(){live=null},getSettings:()=>({deviceId:live})};
      return {getTracks:()=>[track],getVideoTracks:()=>[track]};
    }
  };
  function loadCamera(){
    script.runInNewContext({
      location:{hash:'#test'},history:{replaceState(){}},window:{addEventListener(){}},
      localStorage:{getItem:k=>saved.get(k),setItem:(k,v)=>saved.set(k,v)},
      document:{querySelector:()=>({play:async()=>{}}),getElementById:id=>elements[id]??={setAttribute(k,v){this[k]=v}},addEventListener(){}},
      navigator:{mediaDevices},setTimeout(){},fetch:async()=>({ok:true,text:async()=>''})
    });
  }
  loadCamera();
  await elements.power.onclick();
  await elements.environment.onclick();
  await elements.user.onclick();
  await elements.environment.onclick();
  await elements.power.onclick();
  assert.equal(live,null);
  loadCamera();
  assert.equal(elements.environment['aria-pressed'],'true');
  await elements.power.onclick();
  assert.deepEqual(opened,['front','back','front','back','back']);
  await elements.power.onclick();
  console.log('OK · Cambio de cámara, pausa y preferencia guardada.');
  assert.equal((await post('captura','pc')).status,503);
  assert.equal((await post('espera','intruso')).status,403);
  assert.equal((await post('espera','tablet',undefined,'https://example.org')).status,403);
  assert.equal(await (await post('espera','tablet')).text(),'');
  assert.equal((await post('captura','tablet')).status,403);
  const take=post('captura','pc');
  let id='';
  for(let i=0;i<20&&!id;i++)id=await (await post('espera','tablet')).text();
  assert.match(id,/^[a-f0-9-]{36}$/);
  assert.equal((await post('captura','pc')).status,409);
  assert.equal((await post('foto/'+id,'tablet',Buffer.from('incompleto'))).status,400);
  // Solo simula los límites del JPEG. No evalúa la óptica ni la decodificación.
  const bytes=Buffer.from([255,216,1,2,3,255,217]);
  assert.equal((await post('foto/'+id,'tablet',bytes)).status,200);
  const filename=await (await take).text();
  assert.match(filename,/^capturas\/.+\.jpg$/);
  assert.deepEqual(readFileSync(join(dir,filename)),bytes);
  assert.equal((await post('foto/'+id,'tablet',bytes)).status,409);
  await new Promise(resolve=>setTimeout(resolve,1250));
  const interrupted=post('captura','pc');
  let next='';
  for(let i=0;i<20&&!next;i++)next=await (await post('espera','tablet')).text();
  assert.ok(next);
  await post('pausa','tablet');
  assert.equal((await interrupted).status,409);
  assert.equal((await post('foto/'+next,'tablet',bytes)).status,409);
  assert.equal((await post('captura','pc')).status,503);
  console.log('OK · Control local, sesión, orden única, archivo, pausa y duplicados. Cámara simulada.');
}finally{
  server.close();
  if(dir.startsWith(join(tmpdir(),'wise-test-')))rmSync(dir,{recursive:true,force:true});
}
