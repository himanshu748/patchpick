import {trackerURL} from './tracker-url.mjs';
import {build} from 'esbuild';
import {mkdir,copyFile,readdir} from 'node:fs/promises';

const clientId=process.env.WORKOS_CLIENT_ID||'';
const previewURL=process.env.PATCHPICK_DEV_CONVEX_URL;
const staging=process.env.WORKOS_STAGING==='true';
if(clientId&&!/^client_[A-Za-z0-9]+$/.test(clientId))throw Error('Invalid WorkOS public client ID');
if(previewURL&&(!/^https:\/\/[a-z0-9-]+\.convex\.cloud$/.test(previewURL)||previewURL===trackerURL))throw Error('Use a separate Convex dev deployment');
if(staging&&(!previewURL||process.env.VERCEL_ENV==='production'))throw Error('WorkOS staging requires an isolated preview');
if(clientId&&!staging&&!process.env.WORKOS_API_HOSTNAME)throw Error('Configure a first-party WorkOS API hostname for production sessions');
const settings={clientId,staging,apiHostname:process.env.WORKOS_API_HOSTNAME||undefined,url:previewURL||trackerURL};
await build({define:{PATCHPICK_AUTH:JSON.stringify(settings)},entryPoints:['tracker/client.js'],outfile:'tracker.bundle.js',bundle:true,minify:true,format:'esm'});
await mkdir('public',{recursive:true});
const data=['calls.json','evidence.json','snapshot.json','daily-sample.json','picks-example.json','firecrawl-example.json','OFL-Manrope.txt','site.js','tracker.bundle.js'];
const tools=['benchmark.mjs','replay.mjs','build.mjs','test.mjs','monitor.mjs'];
for(const file of await readdir('.')){
  if(tools.includes(file)||file.endsWith('.test.mjs'))continue;
  if(data.includes(file)||/\.(?:html|css|mjs|woff|webp|jpg|svg)$/.test(file))await copyFile(file,'public/'+file);
}
