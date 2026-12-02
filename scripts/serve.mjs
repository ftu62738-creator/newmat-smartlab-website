import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import {fileURLToPath} from 'node:url';
const root=path.resolve(path.dirname(fileURLToPath(import.meta.url)),'../site');
const port=Number(process.env.PORT||8794);
const types={'.html':'text/html; charset=utf-8','.js':'text/javascript; charset=utf-8','.css':'text/css; charset=utf-8','.json':'application/json; charset=utf-8','.mp4':'video/mp4','.webp':'image/webp','.png':'image/png','.jpg':'image/jpeg','.svg':'image/svg+xml','.woff2':'font/woff2'};
http.createServer((req,res)=>{
 const end=(status,message)=>{res.writeHead(status,{'Content-Type':'text/plain; charset=utf-8'});res.end(message)};
 if(!['GET','HEAD'].includes(req.method)){res.setHeader('Allow','GET, HEAD');return end(405,'Method not allowed')}
 let pathname;try{pathname=decodeURIComponent(new URL(req.url,'http://localhost').pathname)}catch{return end(400,'Bad URL')}
 const target=path.resolve(root,'.'+(pathname==='/'?'/index.html':pathname));
 if(!target.startsWith(root+path.sep))return end(403,'Forbidden');
 let stat;try{stat=fs.statSync(target);if(!stat.isFile())return end(404,'Not found')}catch{return end(404,'Not found')}
 const size=stat.size;let start=0,endByte=size-1,status=200;
 if(req.headers.range){
  const m=/^bytes=(\d*)-(\d*)$/.exec(req.headers.range);
  if(!m||(!m[1]&&!m[2])){res.setHeader('Content-Range',`bytes */${size}`);return end(416,'Invalid range')}
  if(!m[1])start=Math.max(0,size-Number(m[2]));else{start=Number(m[1]);if(m[2])endByte=Math.min(Number(m[2]),size-1)}
  if(start>=size||start>endByte||!Number.isSafeInteger(start)||!Number.isSafeInteger(endByte)){res.setHeader('Content-Range',`bytes */${size}`);return end(416,'Range outside file')}
  status=206;res.setHeader('Content-Range',`bytes ${start}-${endByte}/${size}`);
 }
 res.writeHead(status,{'Content-Type':types[path.extname(target)]||'application/octet-stream','Content-Length':endByte-start+1,'Accept-Ranges':'bytes','Cache-Control':'no-cache','X-Content-Type-Options':'nosniff'});
 if(req.method==='HEAD')return res.end();
 const stream=fs.createReadStream(target,{start,end:endByte});stream.on('error',()=>res.destroy());res.on('close',()=>stream.destroy());stream.pipe(res);
}).listen(port,'127.0.0.1',()=>console.log(`NEWMAT SmartLab\nChinese: http://127.0.0.1:${port}/?lang=zh\nEnglish: http://127.0.0.1:${port}/?lang=en\nPress Ctrl+C to stop.`));
