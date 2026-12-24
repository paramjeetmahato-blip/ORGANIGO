
"use strict";

// V146Q_SECURE_MONITORING_API

const router = require("express").Router();
const mongoose = require("mongoose");
const {rateLimit} = require("express-rate-limit");

const {
  protect,
  authorize
} = require("../middleware/auth");

const monitor = require("../utils/performanceMonitor");

const {
  getTrafficStatus
} = require("../middleware/trafficProtection");

const {
  getCatalogCacheStatus
} = require("../utils/catalogCache");

router.use((req,res,next)=>{
  res.set("Cache-Control","private, no-store");
  next();
});

router.use(
  protect,
  authorize("superadmin")
);

const limiter = rateLimit({
  windowMs:60000,
  limit:30,
  identifier:"system-monitoring",
  standardHeaders:"draft-8",
  legacyHeaders:false,

  keyGenerator:req=>
    "superadmin:"+req.user.userId
});

router.get("/",limiter,(req,res)=>{
  const state = mongoose.connection.readyState;

  const states = {
    0:"disconnected",
    1:"connected",
    2:"connecting",
    3:"disconnecting"
  };

  return res.json({
    success:true,
    scope:"current-server-instance",

    database:{
      connected:state===1,
      status:states[state]||"unknown"
    },

    traffic:getTrafficStatus(),
    caches:getCatalogCacheStatus(),
    performance:monitor.snapshot()
  });
});

module.exports = router;
