import {build} from 'esbuild';
import {mkdir,copyFile,readdir} from 'node:fs/promises';

await build({entryPoints:['tracker/client.js'],outfile:'tracker.bundle.js',define:{__ACCOUNT_V2__:JSON.stringify(process.env.PATCHPICK_ACCOUNT_V2==='1')},bundle:true,minify:true,format:'esm'});
await mkdir('public',{recursive:true});
const data=['calls.json','evidence.json','snapshot.json','daily-sample.json','picks-example.json','firecrawl-example.json','OFL-Geist.txt','OFL-Plus-Jakarta-Sans.txt','site.js','tracker.bundle.js'];
const tools=['benchmark.mjs','replay.mjs','build.mjs','test.mjs','monitor.mjs'];
for(const file of await readdir('.')){
  if(tools.includes(file)||file.endsWith('.test.mjs'))continue;
  if(data.includes(file)||/\.(?:html|css|mjs|woff2|webp|jpg|svg)$/.test(file))await copyFile(file,'public/'+file);
}
