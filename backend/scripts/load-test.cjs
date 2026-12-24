
"use strict";

// V146S_LOCAL_HTTP_LOAD_TEST

const {performance}=require("node:perf_hooks");

const allowedPaths=new Set([
  "/health/live",
  "/health/ready",
  "/api/products?browse=chaibasa",
  "/api/categories",
  "/api/products/partners?browse=chaibasa"
]);

const port=Number(process.argv[2]||5000);
const path=process.argv[3]||"/health/live";
const total=Number(process.argv[4]||100);
const concurrency=Number(process.argv[5]||10);

if(
  !Number.isInteger(port) ||
  port<1 || port>65535 ||
  !allowedPaths.has(path) ||
  !Number.isInteger(total) ||
  total<1 || total>10000 ||
  !Number.isInteger(concurrency) ||
  concurrency<1 || concurrency>100
){
  throw new Error("Unsafe load test configuration");
}

const url="http://127.0.0.1:"+port+path;

let cursor=0;
let failures=0;
let bytes=0;

const statuses={};
const durations=[];

async function worker(){

  while(cursor<total){
    cursor++;

    const start=performance.now();

    try{
      const response=await fetch(url,{
        method:"GET",
        redirect:"error",
        cache:"no-store",
        signal:AbortSignal.timeout(15000)
      });

      const body=await response.arrayBuffer();

      bytes+=body.byteLength;

      statuses[response.status]=
        (statuses[response.status]||0)+1;

    }catch{
      failures++;
    }finally{
      durations.push(
        performance.now()-start
      );
    }
  }
}

function percentile(p){
  const index=Math.max(
    0,Math.ceil(durations.length*p)-1
  );

  return Number(
    durations[index].toFixed(2)
  );
}

async function main(){

  console.log("LOCAL HTTP TEST:",url);

  const start=performance.now();

  await Promise.all(
    Array.from(
      {length:Math.min(total,concurrency)},
      ()=>worker()
    )
  );

  const elapsed=performance.now()-start;

  durations.sort((a,b)=>a-b);

  console.log(JSON.stringify({
    requests:total,
    concurrency,
    statuses,
    transportFailures:failures,
    durationMs:Number(elapsed.toFixed(2)),
    requestsPerSecond:Number(
      (total/(elapsed/1000)).toFixed(2)
    ),
    latency:{
      p50Ms:percentile(0.50),
      p95Ms:percentile(0.95),
      p99Ms:percentile(0.99),
      maxMs:percentile(1)
    },
    responseBytes:bytes
  },null,2));

  if(failures)process.exitCode=1;
}

main().catch(error=>{
  console.error(error);
  process.exitCode=1;
});
