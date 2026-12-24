
"use strict";

// V146_BACKEND_CACHE_ENGINE

function createCache({
  ttlMs=30000,
  maxEntries=100,
  maxPending=100,
  maxBytes=8*1024*1024
}={}){

  for(const value of [
    ttlMs,maxEntries,maxPending,maxBytes
  ]){
    if(!Number.isSafeInteger(value)||value<1){
      throw new Error("Invalid cache configuration");
    }
  }

  const entries=new Map();
  const pending=new Map();

  // V146S_CACHE_PENDING_ACCOUNTING

  let activeLoads=0;
  let bypassActive=0;
  let generation=0;
  let bytes=0;

  const stats={
    hits:0,
    misses:0,
    joined:0,
    evictions:0,
    invalidations:0,
    errors:0,
    bypassed:0
  };

  function remove(key){
    const entry=entries.get(key);

    if(entry){
      bytes-=entry.bytes;
      entries.delete(key);
    }
  }

  function prune(){
    const now=Date.now();

    for(const [key,entry] of entries){
      if(entry.expiresAt<=now){
        remove(key);
      }
    }
  }

  async function get(key,loader){

    if(typeof key!=="string"||
       typeof loader!=="function"){
      throw new Error("Invalid cache request");
    }

    prune();

    const existing=entries.get(key);

    if(existing){
      stats.hits++;

      entries.delete(key);
      entries.set(key,existing);

      return JSON.parse(existing.payload);
    }

    const running=pending.get(key);

    if(running&&running.generation===generation){
      stats.joined++;
      return JSON.parse(await running.promise);
    }

    stats.misses++;

    if(activeLoads>=maxPending){
      stats.bypassed++;
      bypassActive++;

      try{
        const value=await loader();
        const payload=JSON.stringify(value);

        if(typeof payload!=="string"){
          throw new Error("Invalid cache value");
        }

        return JSON.parse(payload);

      }catch(error){
        stats.errors++;
        throw error;
      }finally{
        bypassActive--;
      }
    }

    const currentGeneration=generation;

    activeLoads++;

    const task=Promise.resolve()
      .then(loader)
      .then(value=>{

        const payload=JSON.stringify(value);

        if(typeof payload!=="string"){
          throw new Error("Invalid cache value");
        }

        const size=Buffer.byteLength(payload);

        if(
          currentGeneration===generation &&
          size<=maxBytes
        ){
          remove(key);

          while(
            entries.size>=maxEntries ||
            bytes+size>maxBytes
          ){
            remove(entries.keys().next().value);
            stats.evictions++;
          }

          entries.set(key,{
            payload,
            bytes:size,
            expiresAt:Date.now()+ttlMs
          });

          bytes+=size;
        }

        return payload;
      })
      .catch(error=>{
        stats.errors++;
        throw error;
      })
      .finally(()=>{
        activeLoads--;

        if(pending.get(key)?.promise===task){
          pending.delete(key);
        }
      });

    pending.set(key,{
      generation:currentGeneration,
      promise:task
    });

    return JSON.parse(await task);
  }

  function invalidate(){
    generation++;
    entries.clear();
    bytes=0;
    stats.invalidations++;
  }

  function status(){
    prune();

    return {
      ...stats,
      entries:entries.size,
      pending:activeLoads,
      pendingKeys:pending.size,
      bypassActive,
      totalActiveLoads:activeLoads+bypassActive,
      bytes,
      ttlMs,
      maxEntries,
      maxPending,
      maxBytes
    };
  }

  return {
    get,
    invalidate,
    status
  };
}

module.exports={createCache};
