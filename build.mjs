import {build} from 'esbuild';
import {mkdir,copyFile,readdir,readFile,writeFile} from 'node:fs/promises';
import {actions} from './usage.mjs';

await build({entryPoints:['tracker/client.js'],outfile:'tracker.bundle.js',define:{__ACCOUNT_V2__:JSON.stringify(process.env.PATCHPICK_ACCOUNT_V2==='1')},bundle:true,minify:true,format:'esm'});
await mkdir('public/usage',{recursive:true});
for (const action of actions) await writeFile('public/usage/'+action+'.txt','ok\n');
await build({
  entryPoints:['server/analytics.js'], outfile:'public/site.js', bundle:true, minify:true, format:'iife',
  define:{__OBSERVABILITY_CONFIG__:JSON.stringify(process.env.VERCEL_OBSERVABILITY_CLIENT_CONFIG || '')},
  banner:{js:await readFile('site.js','utf8')}
});
const data=['calls.json','evidence.json','snapshot.json','daily-sample.json','picks-example.json','firecrawl-example.json','OFL-Geist.txt','OFL-Plus-Jakarta-Sans.txt','tracker.bundle.js'];
const tools=['benchmark.mjs','replay.mjs','build.mjs','test.mjs','monitor.mjs'];
for(const file of await readdir('.')){
  if(tools.includes(file)||file.endsWith('.test.mjs'))continue;
  if (file.endsWith('.html')) {
    const html=await readFile(file,'utf8');
    // Never pass search parameters or sign-in codes in same-origin Referer headers.
    await writeFile('public/'+file,html.replace('<head>','<head><meta name="referrer" content="strict-origin">'));
    continue;
  }
  if(data.includes(file)||/\.(?:html|css|mjs|woff2|webp|jpg|svg)$/.test(file))await copyFile(file,'public/'+file);
}
