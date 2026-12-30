import {defineConfig} from 'vitest/config';
// Convex loads WASM imports as WebAssembly.Module. Match that behavior in Node.
export default defineConfig({
  plugins:[{name:'convex-wasm',enforce:'pre',load(id){
    if(id.includes('/password-hash-wasm/') && id.endsWith('.wasm'))
      return 'import {readFileSync} from "node:fs";export default new WebAssembly.Module(readFileSync('+JSON.stringify(id)+'));';
  }}],
  test:{server:{deps:{inline:['password-hash-wasm']}}}
});
