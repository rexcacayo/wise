// WISE • prueba de captura local. Node.js 20+ sin dependencias.
import http from 'node:http';
import { randomBytes, randomUUID } from 'node:crypto';
import { readFileSync, mkdirSync, writeFileSync, unlinkSync } from 'node:fs';
import { execFileSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { resolve } from 'node:path';

const port = 18745, host = '127.0.0.1:' + port, base = 'http://' + host;
const root = fileURLToPath(new URL('.', import.meta.url));
const controlFile = resolve(root, '.sesion');
const key = () => randomBytes(24).toString('hex');
export function bridge(dir, camera, control) {
  const page = readFileSync(resolve(root, 'camara.html'));
  let seen = 0, pending, last = 0;
  const server = http.createServer(async (req, res) => {
    res.setHeader('Cache-Control', 'no-store');
    res.setHeader('Content-Security-Policy', "default-src 'none'; script-src 'unsafe-inline'; style-src 'unsafe-inline'; media-src blob: 'self'; connect-src 'self'; frame-ancestors 'none'; base-uri 'none'");
    res.setHeader('X-Content-Type-Options', 'nosniff');
    const reply = (code, value, type='text/plain; charset=utf-8') => {
      res.writeHead(code, {'Content-Type':type}); res.end(value);
    };
    if(req.headers.host !== host || (req.headers.origin && req.headers.origin !== base)) return reply(403,'Origen rechazado');
    if(req.method === 'GET' && req.url === '/') return reply(200,page,'text/html; charset=utf-8');
    if(req.method !== 'POST') return reply(405,'Acceso denegado');
    const token = req.headers.authorization;
    if(token === 'Bearer ' + control) {
      const online = Date.now()-seen < 2400;
      if(req.url === '/estado') return reply(200,online ? 'Cámara activa' : 'Cámara desconectada');
      if(req.url !== '/captura') return reply(404,'Orden desconocida');
      if(!online) return reply(503,'Activa la cámara de la tablet y mantén la pestaña visible.');
      if(pending || Date.now()-last < 1200) return reply(409,'Hay una captura en curso o muy reciente.');
      const job = {id:randomUUID(), reply};
      pending = job;
      job.timer = setTimeout(() => {
        if(pending === job) { pending = null; reply(504,'Tiempo agotado. No se guardó ninguna foto.'); }
      }, 10000);
      res.on('close',()=>{ if(pending === job){ clearTimeout(job.timer); pending=null; } });
      return;
    }
    if(token !== 'Bearer ' + camera) return reply(403,'Sesión incorrecta');
    if(req.url === '/espera') { seen = Date.now(); return reply(200,pending?.id || ''); }
    if(req.url === '/pausa') {
      seen=0;
      if(pending){
        clearTimeout(pending.timer);
        pending.reply(409,'Captura cancelada al pausar o cambiar la cámara.');
        pending=null;
      }
      return reply(200,'Pausa');
    }
    if(!req.url.startsWith('/foto/')) return reply(403,'Orden reservada al PC');
    const job = pending;
    if(!job || req.url !== '/foto/'+job.id) return reply(409,'Orden caducada');
    const n = Number(req.headers['content-length']);
    if(req.headers['content-type'] !== 'image/jpeg' || !(n > 4 && n <= 8000000)) return reply(400,'JPEG no válido o demasiado grande');
    try {
      const chunks = [];
      for await (const chunk of req) chunks.push(chunk);
      const jpeg = Buffer.concat(chunks);
      if(jpeg.length !== n || jpeg.readUInt16BE(0)!==0xffd8 || jpeg.readUInt16BE(n-2)!==0xffd9) return reply(400,'JPEG incompleto');
      if(pending !== job) return reply(409,'Orden caducada');
      const filename = 'capturas/' + new Date().toISOString().replace(/[:.]/g,'-') + '-' + job.id.slice(0,8) + '.jpg';
      mkdirSync(resolve(dir,'capturas'),{recursive:true});
      writeFileSync(resolve(dir,filename),jpeg,{flag:'wx'});
      last=Date.now(); clearTimeout(job.timer); pending=null;
      job.reply(200,filename); reply(200,'Foto guardada en el PC');
    } catch {
      if(pending === job){ clearTimeout(job.timer); pending=null; job.reply(500,'Captura interrumpida'); }
      reply(500,'Error al guardar');
    }
  });
  server.requestTimeout = 15000;
  return server;
}

function start() {
  const camera = key(), control = key(), tcp = 'tcp:'+port;
  const adb = (...args) => execFileSync('adb', ['-d',...args],{encoding:'utf8',timeout:12000});
  const server = bridge(root,camera,control);
  server.on('error',()=>{console.error('No se pudo abrir el puerto local 18745. ¿Ya está abierto WISE?');process.exitCode=1;});
  server.listen(port,'127.0.0.1',()=>{
    let linked=false;
    try {
      if(adb('get-state').trim()!=='device') throw Error();
      adb('reverse','--no-rebind',tcp,tcp); linked=true;
      writeFileSync(controlFile,control,{mode:0o600});
      // El fragmento queda en el navegador, fuera de las peticiones HTTP.
      adb('shell','am','start','-a','android.intent.action.VIEW','-d',base+'/#'+camera);
      console.log('WISE • Pulsa Activar en la tablet. En otra terminal ejecuta node wise.mjs captura. Ctrl+C para terminar.');
    } catch {
      console.error('Comprueba ADB, la autorización USB, el navegador y que solo la tablet esté conectada por USB. Consulta LEEME.md.');
      process.exitCode=1; server.close();
    }
    process.once('exit',()=>{
      if(linked) { try{adb('reverse','--remove',tcp);}catch{} }
      try{ if(readFileSync(controlFile,'utf8')===control) unlinkSync(controlFile); }catch{}
    });
    process.once('SIGINT',()=>process.exit(0));
    process.once('SIGTERM',()=>process.exit(0));
  });
}
async function main(command) {
  if(command==='iniciar') return start();
  if(!['estado','captura'].includes(command)) throw Error('Uso: node wise.mjs iniciar | estado | captura');
  let response;
  try {
    response=await fetch(base+'/'+command,{method:'POST',headers:{Authorization:'Bearer '+readFileSync(controlFile,'utf8')},signal:AbortSignal.timeout(14000),redirect:'error'});
  } catch {throw Error('Sesión no disponible. Ejecuta primero node wise.mjs iniciar.');}
  const result = await response.text();
  if(!response.ok) throw Error(result);
  console.log(result);
}
if(process.argv[1] && resolve(process.argv[1])===fileURLToPath(import.meta.url)) {
  main(process.argv[2]).catch(e=>{console.error(e.message);process.exitCode=1;});
}
