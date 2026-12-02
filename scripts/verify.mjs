import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import {fileURLToPath} from 'node:url';
const root=path.resolve(path.dirname(fileURLToPath(import.meta.url)),'..');
const manifest=JSON.parse(fs.readFileSync(path.join(root,'manifests/assets.json'),'utf8'));
let bytes=0;
for(const item of manifest.assets){const content=fs.readFileSync(path.join(root,item.path));const sha=crypto.createHash('sha256').update(content).digest('hex');if(content.length!==item.bytes||sha!==item.sha256)throw new Error('Asset verification failed: '+item.path);bytes+=content.length}
const sums=path.join(root,'manifests/files.sha256');let files=0;
if(fs.existsSync(sums))for(const line of fs.readFileSync(sums,'utf8').trim().split('\n')){if(!line)continue;const [hash,...parts]=line.split('  '),name=parts.join('  ');if(crypto.createHash('sha256').update(fs.readFileSync(path.join(root,name))).digest('hex')!==hash)throw new Error('File verification failed: '+name);files++}
console.log(JSON.stringify({status:'PASS',assets:manifest.assets.length,assetBytes:bytes,verifiedFiles:files}));
