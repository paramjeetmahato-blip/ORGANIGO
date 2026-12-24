
const mongoose=require("mongoose");

const {
  isCheckoutTraffic
}=require("../utils/checkoutTraffic");

// V146_TRAFFIC_PROTECTION

function readLimit(name,fallback){
  const value=Number(process.env[name]||fallback);

  if(!Number.isInteger(value)||value<1||value>2000){
    throw new Error("Invalid "+name);
  }

  return value;
}

const generalLimit=readLimit(
  "API_GENERAL_CONCURRENCY",60
);

const checkoutLimit=readLimit(
  "API_CHECKOUT_CONCURRENCY",20
);

const active={
  general:0,
  checkout:0
};

const rejected={
  general:0,
  checkout:0,
  database:0
};

let draining=false;

function trafficProtection(req,res,next){
  if(draining || mongoose.connection.readyState!==1){
    rejected.database++;

    res.set("Retry-After","5");
    res.set("Cache-Control","no-store");

    return res.status(503).json({
      success:false,
      code:"SERVICE_UNAVAILABLE",
      message:"Service temporarily unavailable."
    });
  }

  // V146S_RECOVERY_PRIORITY

  const checkout=isCheckoutTraffic(req);

  const lane=checkout?"checkout":"general";

  const limit=checkout?checkoutLimit:generalLimit;

  if(active[lane]>=limit){
    rejected[lane]++;

    res.set("Retry-After","3");
    res.set("Cache-Control","no-store");

    return res.status(503).json({
      success:false,
      code:"SERVER_BUSY",
      message:"Server is busy. Please try again shortly."
    });
  }

  active[lane]++;

  let released=false;

  function release(){
    if(released)return;
    released=true;
    active[lane]--;
  }

  res.once("finish",release);
  res.once("close",release);

  next();
}

function getTrafficStatus(){
  return {
    draining,
    active:{...active},
    rejected:{...rejected},
    limits:{
      general:generalLimit,
      checkout:checkoutLimit
    }
  };
}

function beginDrain(){
  draining=true;
}

module.exports={
  trafficProtection,
  getTrafficStatus,
  beginDrain
};
