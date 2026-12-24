
"use strict";

// V146Q_PERFORMANCE_MONITOR

const os = require("node:os");

const {
  performance,
  monitorEventLoopDelay
} = require("node:perf_hooks");

const buckets = [
  10,25,50,100,200,300,500,
  750,1000,2000,5000,10000,
  30000,60000
];

const groups = new Set([
  "branding","auth","customer",
  "addresses","delivery-settings",
  "licenses","commerce","orders",
  "riders","rider-finance","products",
  "product-images","cloud-images",
  "categories","organizations",
  "super-admin","store-admins",
  "kitchens","subscription-offers",
  "employee-access","department-reports",
  "support","notifications"
]);

const methods = new Set([
  "GET","POST","PUT","PATCH",
  "DELETE","HEAD","OPTIONS"
]);

function createStats() {
  return {
    requests:0,
    active:0,
    completed:0,
    successful:0,
    redirects:0,
    clientErrors:0,
    serverErrors:0,
    aborted:0,
    slow:0,
    totalMs:0,
    maxMs:0,
    histogram:Array(buckets.length+1).fill(0)
  };
}

const total = createStats();
const routes = new Map();

const delay = monitorEventLoopDelay({
  resolution:20
});

delay.enable();

let previousCPU = process.cpuUsage();
let previousTime = performance.now();
let cpuPercent = null;

function round(value) {
  return Number.isFinite(value)
    ? Math.round(value*100)/100
    : null;
}

function mb(bytes) {
  return round(bytes/1024/1024);
}

function sampleCPU() {
  const now = performance.now();
  const current = process.cpuUsage();
  const elapsed = now-previousTime;

  if(elapsed<=0) return;

  const used =
    current.user-previousCPU.user+
    current.system-previousCPU.system;

  cpuPercent = round(
    used/(elapsed*1000)*100
  );

  previousCPU = current;
  previousTime = now;
}

const timer = setInterval(sampleCPU,5000);
timer.unref();

function record(stats,elapsed,status,aborted) {
  stats.active = Math.max(0,stats.active-1);

  if(aborted) {
    stats.aborted++;
    return;
  }

  stats.completed++;
  stats.totalMs += elapsed;
  stats.maxMs = Math.max(stats.maxMs,elapsed);

  if(status>=500) stats.serverErrors++;
  else if(status>=400) stats.clientErrors++;
  else if(status>=300) stats.redirects++;
  else if(status>=200) stats.successful++;

  if(elapsed>=1000) stats.slow++;

  const index = buckets.findIndex(
    limit=>elapsed<=limit
  );

  stats.histogram[
    index===-1 ? buckets.length : index
  ]++;
}

function middleware(req,res,next) {
  const start = performance.now();

  const segment =
    req.path.split("/")[1]?.toLowerCase();

  const group = groups.has(segment)
    ? segment : "other";

  const method = methods.has(req.method)
    ? req.method : "OTHER";

  const key = method+" "+group;

  if(!routes.has(key)) {
    routes.set(key,createStats());
  }

  const route = routes.get(key);

  total.requests++;
  total.active++;
  route.requests++;
  route.active++;

  let finished = false;

  function complete(aborted) {
    if(finished) return;
    finished = true;

    const elapsed = performance.now()-start;

    record(total,elapsed,res.statusCode,aborted);
    record(route,elapsed,res.statusCode,aborted);
  }

  res.once("finish",()=>complete(false));

  res.once("close",()=>{
    complete(!res.writableFinished);
  });

  next();
}

function summarize(stats) {
  let cumulative = 0;
  let p95 = null;

  if(stats.completed) {
    const target = Math.ceil(stats.completed*0.95);

    for(let i=0;i<stats.histogram.length;i++) {
      cumulative += stats.histogram[i];

      if(cumulative>=target) {
        p95 = buckets[i] ?? null;
        break;
      }
    }
  }

  return {
    requests:stats.requests,
    active:stats.active,
    completed:stats.completed,
    successful:stats.successful,
    redirects:stats.redirects,
    clientErrors:stats.clientErrors,
    serverErrors:stats.serverErrors,
    aborted:stats.aborted,
    slow:stats.slow,

    averageMs:stats.completed
      ? round(stats.totalMs/stats.completed)
      : null,

    maxMs:stats.completed
      ? round(stats.maxMs)
      : null,

    p95UpperBoundMs:p95,

    p95Above60000Ms:
      stats.completed>0 && p95===null
  };
}

function snapshot() {
  const memory = process.memoryUsage();

  return {
    collectedAt:new Date().toISOString(),
    uptimeSeconds:Math.floor(process.uptime()),

    cpu:{
      processPercent:cpuPercent,
      logicalCores:os.cpus().length
    },

    memory:{
      rssMB:mb(memory.rss),
      heapUsedMB:mb(memory.heapUsed),
      heapTotalMB:mb(memory.heapTotal),
      externalMB:mb(memory.external),
      systemTotalMB:mb(os.totalmem()),
      systemFreeMB:mb(os.freemem())
    },

    eventLoop:{
      meanMs:delay.count
        ? round(delay.mean/1e6):null,

      maxMs:delay.count
        ? round(delay.max/1e6):null,

      p95Ms:delay.count
        ? round(delay.percentile(95)/1e6):null
    },

    requests:summarize(total),

    routeGroups:[...routes.entries()]
      .map(([group,stats])=>({
        group,
        ...summarize(stats)
      }))
      .sort((a,b)=>b.requests-a.requests)
  };
}

function stop() {
  clearInterval(timer);
  delay.disable();
}

module.exports = {
  middleware,
  snapshot,
  stop
};
