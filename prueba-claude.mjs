import {strict as assert} from 'node:assert';
import {mkdtempSync,writeFileSync,mkdirSync,readFileSync,rmSync,readdirSync} from 'node:fs';
import {join,dirname} from 'node:path';
import {tmpdir} from 'node:os';
import {fileURLToPath} from 'node:url';
import {spawnSync} from 'node:child_process';
import {randomBytes} from 'node:crypto';
import {callCamera,configure,dispatch} from './claude.mjs';
const dir=mkdtempSync(join(tmpdir(),'wise-mcp-'));
const script=join(dirname(fileURLToPath(import.meta.url)),'claude.mjs');
try{
  const file=join(dir,'config.json');
  const config={mcpServers:{anterior:{command:'existing'}},preferences:{theme:'dark'}};
  writeFileSync(file,JSON.stringify(config));
  configure(file,'instalar');
  const installed=JSON.parse(readFileSync(file,'utf8'));
  assert.deepEqual(installed.mcpServers.anterior,config.mcpServers.anterior);
  assert.equal(installed.mcpServers.wise.args[0],script);
  configure(file,'instalar');
  assert.equal(readdirSync(dir).filter(x=>x.endsWith('.bak')).length,1);
  configure(file,'quitar');
  assert.deepEqual(JSON.parse(readFileSync(file,'utf8')),config);
  writeFileSync(file,JSON.stringify({mcpServers:{wise:{command:'other'}}}));
  assert.throws(()=>configure(file,'instalar'),/otro conector/);
  console.log('OK · Prueba de instalación, copia y retirada en una configuración temporal.');
  const rpc=(id,method,params)=>({jsonrpc:'2.0',id,method,params});
  const input=[rpc(1,'initialize',{protocolVersion:'2025-06-18'}),rpc(undefined,'notifications/initialized'),rpc(2,'tools/list'),rpc(3,'ping')];
  const proc=spawnSync(process.execPath,[script,'servir'],{input:input.map(x=>JSON.stringify(x)).join('\n')+'\n',encoding:'utf8',timeout:5000});
  assert.equal(proc.status,0,proc.stderr);
  const data=proc.stdout.trim().split('\n').map(s=>JSON.parse(s));
  assert.equal(data.length,3);
  assert.equal(data[0].result.protocolVersion,'2025-06-18');
  assert.deepEqual(data[1].result.tools.map(t=>t.name),['wise_estado','wise_capturar']);
  assert.equal(data[2].id,3);
  console.log('OK · Intercambio MCP por entrada y salida estándar.');
  const secret=randomBytes(24).toString('hex');
  writeFileSync(join(dir,'.sesion'),secret);
  const photo='capturas/2026-01-01T10-10-10-001Z-a1234567.jpg';
  const jpg=Buffer.from([255,216,3,4,5,255,217]);
  mkdirSync(join(dir,'capturas'));
  writeFileSync(join(dir,photo),jpg);
  let count=0;
  const mock=async (url,options)=>{
    assert.equal(options.headers.Authorization,'Bearer '+secret);
    if(url.endsWith('/estado'))return new Response('Cámara activa');
    assert.equal(url,'http://127.0.0.1:18745/captura');
    count++;
    return new Response(photo);
  };
  const run=name=>callCamera(name,dir,mock);
  const call=(name,args)=>dispatch(rpc(4,'tools/call',{name,arguments:args}),run);
  assert.equal((await call('wise_estado')).result.content[0].text,'Cámara activa');
  assert.equal((await call('wise_capturar',{path:'otro.jpg'})).error.code,-32602);
  assert.equal((await call('leer_archivo')).error.code,-32602);
  assert.equal(count,0);
  const image=(await call('wise_capturar')).result.content[1];
  assert.deepEqual(image,{type:'image',mimeType:'image/jpeg',data:jpg.toString('base64')});
  assert.equal(count,1);
  for(const unavailable of [new Response('',{status:503}),new Response('../archivo.jpg')]){
    const failed=await callCamera('wise_capturar',dir,async()=>unavailable);
    assert.equal(failed.isError,true);
    assert.ok(!failed.content.some(c=>c.type==='image'));
  }
  console.log('OK · Captura simulada, rechazo de rutas y fallo sin recuperar fotos previas.');
}finally{
  if(dirname(dir)===tmpdir()&&dir.startsWith(join(tmpdir(),'wise-mcp-')))rmSync(dir,{recursive:true,force:true});
}
