// Adaptador local de Claude Desktop. Sin dependencias ni credenciales de Anthropic.
import {readFileSync,writeFileSync,renameSync,mkdirSync,existsSync,realpathSync,lstatSync} from 'node:fs';
import {dirname,join,resolve} from 'node:path';
import {fileURLToPath} from 'node:url';
import {createInterface} from 'node:readline';
import {randomUUID} from 'node:crypto';
import {isDeepStrictEqual} from 'node:util';

const script=fileURLToPath(import.meta.url), root=dirname(script);
const entry={command:process.execPath,args:[script,'servir']};
const inputSchema={type:'object',properties:{},additionalProperties:false};
const tools=[
  {name:'wise_estado',description:'Comprueba si la cámara WISE está activa. No toma fotos.',inputSchema,
   annotations:{readOnlyHint:true,openWorldHint:false}},
  {name:'wise_capturar',description:'Solo ante una petición expresa de una foto nueva. Hace una captura en la tablet, guarda un JPEG en el PC y devuelve la imagen a esta conversación. No repetir automáticamente.',inputSchema,
   annotations:{readOnlyHint:false,destructiveHint:false,idempotentHint:false,openWorldHint:false}}
];
const text=t=>({type:'text',text:t});
const failure=t=>({isError:true,content:[text(t)]});

export async function callCamera(name,dir=root,request=fetch) {
  const capture=name==='wise_capturar';
  if(!capture && name!=='wise_estado')return failure('Herramienta desconocida.');
  try{
    const secret=readFileSync(join(dir,'.sesion'),'utf8').trim();
    if(!/^[a-f0-9]{48}$/.test(secret))return failure('Sesión de WISE inválida.');
    const response=await request('http://127.0.0.1:18745/'+(capture?'captura':'estado'),{
      method:'POST',headers:{Authorization:'Bearer '+secret},redirect:'error',signal:AbortSignal.timeout(14000)
    });
    if(!response.ok)return failure('WISE no pudo completar la petición. Comprueba el encuadre, la conexión y que la tablet indique Lista. No se ha recuperado una foto anterior.');
    const result=(await response.text()).trim();
    if(!capture)return {content:[text(result==='Cámara activa'?'Cámara activa':'Cámara desconectada')]};
    if(!/^capturas\/\d{4}-\d\d-\d\dT\d\d-\d\d-\d\d-\d{3}Z-[\da-f]{8}\.jpg$/.test(result))
      return failure('Respuesta de captura inesperada.');
    const file=join(dir,result);
    if(realpathSync(file)!==join(realpathSync(dir),result)||lstatSync(file).isSymbolicLink())
      return failure('Se rechazó la ruta de captura.');
    const image=readFileSync(file);
    if(image.length<5||image.length>8000000||image.readUInt16BE()!==0xffd8||image.readUInt16BE(image.length-2)!==0xffd9)
      return failure('Imagen incompleta.');
    return {content:[text('Nueva captura de WISE · '+result.slice(9)),{type:'image',mimeType:'image/jpeg',data:image.toString('base64')}]};
  }catch{return failure('No se pudo acceder a WISE. Comprueba que node wise.mjs iniciar sigue abierto en la carpeta del conector.');}
}

export async function dispatch(m,run=callCamera){
  const id=m?.id??null;
  const error=(code,message)=>({jsonrpc:'2.0',id,error:{code,message}});
  const ok=result=>({jsonrpc:'2.0',id,result});
  if(!m||m.jsonrpc!=='2.0'||typeof m.method!=='string')return error(-32600,'Petición inválida');
  if(id===null)return null;
  if(typeof id!=='string'&&!Number.isSafeInteger(id))return error(-32600,'Identificador inválido');
  switch(m.method){
    case 'initialize': {
      const versions=['2025-11-25','2025-06-18','2025-03-26','2024-11-05'];
      const v=m.params?.protocolVersion;
      return ok({protocolVersion:versions.includes(v)?v:versions[0],capabilities:{tools:{}},serverInfo:{name:'wise',version:'0.2.1'}});
    }
    case 'ping':return ok({});
    case 'tools/list':return ok({tools});
    case 'tools/call': {
      const name=m.params?.name, args=m.params?.arguments??{};
      if(!tools.some(t=>t.name===name)||typeof args!=='object'||Array.isArray(args)||Object.keys(args).length)
        return error(-32602,'Se requiere una herramienta WISE sin argumentos');
      return ok(await run(name));
    }
    default:return error(-32601,'Método desconocido');
  }
}
async function serve(){
  const lines=createInterface({input:process.stdin,crlfDelay:Infinity});
  for await(const line of lines){
    if(!line.trim())continue;
    let response;
    try{response=await dispatch(JSON.parse(line));}
    catch{response={jsonrpc:'2.0',id:null,error:{code:-32700,message:'JSON inválido'}};}
    if(response)process.stdout.write(JSON.stringify(response)+'\n');
  }
}
// Claude Desktop puede conservar su configuración de Roaming después de migrar.
// Las versiones empaquetadas usan una carpeta propia bajo Local/Claude-Data.
export function desktopConfig(env=process.env){
  if(!env.APPDATA)throw Error('El instalador requiere Windows.');
  const filename='claude_desktop_config.json';
  const family='Claude_pzs8sxrjxfjjc';
  const localRoots=new Set();
  if(env.USERPROFILE)localRoots.add(join(env.USERPROFILE,'AppData','Local'));
  if(env.LOCALAPPDATA)localRoots.add(env.LOCALAPPDATA);
  for(const local of localRoots){
    const modern=join(local,'Claude-Data',family.toLowerCase());
    const packaged=join(local,'Packages',family,'LocalCache','Roaming','Claude');
    for(const dir of [modern,packaged]){
      const file=join(dir,filename);
      if(existsSync(file)||existsSync(join(dir,'logs','mcp.log')))return file;
    }
  }
  return join(env.APPDATA,'Claude',filename);
}
export function configure(file,action){
  const original=existsSync(file)?readFileSync(file):null;
  const cfg=original?JSON.parse(original.toString('utf8').replace(/^\uFEFF/,'')):{};
  if(!cfg||typeof cfg!=='object'||Array.isArray(cfg))throw Error('Formato de configuración inesperado.');
  const servers=cfg.mcpServers??={};
  if(typeof servers!=='object'||Array.isArray(servers))throw Error('La sección mcpServers no es válida.');
  if(action==='comprobar')return isDeepStrictEqual(servers.wise,entry)?'WISE registrado':'WISE sin registrar en esta ruta';
  if(Object.hasOwn(servers,'wise')&&!isDeepStrictEqual(servers.wise,entry))throw Error('Ya existe otro conector llamado wise. No se ha modificado.');
  if(action==='quitar'){
    if(!servers.wise)return 'WISE no estaba registrado.';
    delete servers.wise;
  }else if(action==='instalar'){
    if(servers.wise)return 'WISE ya estaba registrado.';
    servers.wise=entry;
  }else throw Error('Acción no válida.');
  mkdirSync(dirname(file),{recursive:true});
  const temp=file+'.'+randomUUID()+'.tmp';
  if(original){
    if(!readFileSync(file).equals(original))throw Error('La configuración cambió. Vuelve a intentarlo.');
    writeFileSync(file+'.wise-'+Date.now()+'.bak',original,{flag:'wx',mode:0o600});
  }
  writeFileSync(temp,JSON.stringify(cfg,null,2)+'\n',{flag:'wx',mode:0o600});
  if(!isDeepStrictEqual(JSON.parse(readFileSync(temp,'utf8')),cfg))throw Error('No se pudo verificar la configuración.');
  if(original?!readFileSync(file).equals(original):existsSync(file))throw Error('La configuración cambió. No se ha reemplazado.');
  renameSync(temp,file);
  const actual=JSON.parse(readFileSync(file,'utf8'));
  if(!isDeepStrictEqual(actual,cfg))throw Error('Revisa la configuración. El archivo guardado cambió.');
  return (action==='instalar'?'WISE registrado.':'WISE retirado.')+' Cierra Claude Desktop por completo y vuelve a abrirlo.';
}
if(process.argv[1]&&resolve(process.argv[1])===script){
  const action=process.argv[2]||'servir';
  if(action==='servir')await serve();
  else try{
    const file=desktopConfig();
    console.log('Configuración de Claude Desktop:',file);
    console.log(configure(file,action));
  }catch(e){console.error('No se pudo configurar WISE.',e instanceof SyntaxError?'JSON de Claude no válido.':e.message);process.exitCode=1;}
}
