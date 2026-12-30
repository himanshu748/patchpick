import {get,put} from '@vercel/blob';

const path = 'radar/state-v1.json';
export const store = {
  async read() {
    const result = await get(path,{access:'private',useCache:false});
    if (!result) return null;
    if (result.statusCode!==200 || !result.blob?.etag) throw Error('Store unavailable');
    const value = await new Response(result.stream).json();
    if (!/^\d{4}-\d{2}-\d{2}$/.test(value.day) || typeof value.paused!=='boolean') throw Error('Invalid state');
    return {etag:result.blob.etag, value};
  },
  async write(value,etag) {
    const result = await put(path,JSON.stringify(value),{
      access:'private', addRandomSuffix:false, contentType:'application/json',
      ...(etag ? {ifMatch:etag,allowOverwrite:true} : {allowOverwrite:false})
    });
    return result.etag;
  }
};
