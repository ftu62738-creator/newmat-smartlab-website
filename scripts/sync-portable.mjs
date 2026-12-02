import fs from 'node:fs';
import path from 'node:path';
import {fileURLToPath} from 'node:url';
const root=path.resolve(path.dirname(fileURLToPath(import.meta.url)),'..');
const manifest=JSON.parse(fs.readFileSync(path.join(root,'manifests/assets.json'),'utf8'));
const files=['index.html','src/lib/applications-layout.css','src/lib/experiment-six-wheel.css','src/lib/experiment-six-film.css','src/lib/experiment-editorial.css','src/lib/site-i18n.css','src/lib/site-i18n.js','src/lib/site-translations.js','src/lib/showcase-runtime.js','src/lib/dataloop-runtime.js','src/lib/applications-motion.js','src/lib/experiment-direct-navigation.js','src/lib/experiment-wheel-timing.js','vendor/three-classic.js'];
for(const file of files){
 let content=fs.readFileSync(path.join(root,'source/miaoda',file),'utf8');
 for(const asset of manifest.assets){
  const media=asset.path.replace(/^site\//,'');
  const relative=file.endsWith('.css')?path.posix.relative(path.posix.dirname(file),media):'./'+media;
  content=content.split(asset.sourcePath).join(relative);
 }
 if(file==='index.html')content=content.replace(/<script type="module" src="\/src\/index\.tsx"><\/script>\s*/,'').replace(/(["'])\/src\//g,'$1./src/');
 if(content.includes('/spark/app/'))throw new Error('Unmapped platform asset in '+file);
 const target=path.join(root,'site',file);fs.mkdirSync(path.dirname(target),{recursive:true});fs.writeFileSync(target,content);
}
fs.copyFileSync(path.join(root,'source/miaoda/public/favicon.svg'),path.join(root,'site/favicon.svg'));
console.log('Generated portable site: '+files.length+' source files; '+manifest.assets.length+' local assets.');
