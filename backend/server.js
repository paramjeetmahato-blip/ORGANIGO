const express = require("express");
const connectDB = require("./config/database");
const browserOrigins = require("./config/browserOrigins");
const mongoose = require("mongoose");
require("dotenv").config();
const helmet = require("helmet");
const { rateLimit } = require("express-rate-limit");

const {
  trafficProtection,
  getTrafficStatus,
  beginDrain
}=require("./middleware/trafficProtection");

// V146_TRAFFIC_INTEGRATION

const app = express();

// =================================
// ENVIRONMENT VALIDATION
// =================================

const requiredEnvVariables = ["MONGO_URI", "JWT_SECRET"];

for (const variable of requiredEnvVariables) {
  if (!process.env[variable]) {
    console.error(`Missing environment variable: ${variable}`);
    process.exit(1);
  }
}

// =================================
// BASIC CONFIGURATION
// =================================

const PORT = process.env.PORT || 5000;

app.disable("x-powered-by");

// V146_SECURE_PROXY_CONFIG

const { apiRateLane, proxyHops } = require("./utils/apiRatePolicy");
const trustedProxyHops = proxyHops(process.env);
app.set("trust proxy", trustedProxyHops || false);
console.log("Trusted proxy hops:", trustedProxyHops);

// =================================
// SECURITY MIDDLEWARE
// =================================

app.use(helmet());
app.use(browserOrigins());

// General API Rate Limiting

// V146_GENERAL_API_LIMIT

const productionMode=
  process.env.NODE_ENV==="production" ||
  Boolean(process.env.RENDER);

const generalApiLimit=Number(
  process.env.API_GENERAL_RATE_LIMIT ??
  (productionMode?300:1200)
);

if(
  !Number.isInteger(generalApiLimit) ||
  generalApiLimit<300 ||
  generalApiLimit>10000
){
  throw new Error("Invalid API_GENERAL_RATE_LIMIT");
}

const apiLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  limit: generalApiLimit,
  identifier: "general-api",
  standardHeaders: "draft-8",
  legacyHeaders: false,
  handler: (req, res) => {
    res.set("Cache-Control", "no-store");
    return res.status(429).json({
      success: false, code: "RATE_LIMIT_EXCEEDED",
      message: "Too many requests. Please try again later."
    });
  },
});

// Separate public-read budget. Route-level product/partner limits remain
// active, as do the general, authentication, checkout and concurrency limits.
const publicReadLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  limit: 900,
  identifier: "public-storefront",
  standardHeaders: "draft-8",
  legacyHeaders: false,
  handler: (req, res) => {
    res.set("Cache-Control", "no-store");
    return res.status(429).json({
      success: false, code: "RATE_LIMIT_EXCEEDED",
      message: "Storefront is busy. Please try again shortly."
    });
  }
});

// V146Q_MONITORING_INTEGRATION

const performanceMonitor =
  require("./utils/performanceMonitor");

app.use("/api",performanceMonitor.middleware);

// V146S_CHECKOUT_RATE_BUDGET

const checkoutIPLimit=Number(
  process.env.API_CHECKOUT_IP_LIMIT ?? 180
);

if(
  !Number.isInteger(checkoutIPLimit) ||
  checkoutIPLimit<60 ||
  checkoutIPLimit>2000
){
  throw new Error("Invalid API_CHECKOUT_IP_LIMIT");
}

const checkoutIPLimiter=rateLimit({
  windowMs:15*60*1000,
  limit:checkoutIPLimit,
  identifier:"checkout-ip",
  standardHeaders:"draft-8",
  legacyHeaders:false,

  handler:(req,res)=>{
    res.set("Cache-Control","no-store");

    return res.status(429).json({
      success:false,
      code:"RATE_LIMIT_EXCEEDED",
      message:"Too many checkout requests. Please try again shortly."
    });
  }
});

app.use("/api",(req,res,next)=>{
  const lane = apiRateLane(req);
  const limiter = lane === "checkout" ? checkoutIPLimiter
    : lane === "public" ? publicReadLimiter : apiLimiter;

  return limiter(req,res,next);
});

// Bounded API request admission
app.use("/api", trafficProtection);

// V1483_PUBLIC_COMPRESSION
const compression=require("compression");

app.use(
  ["/api/products","/api/categories"],
  compression({
    threshold:1024,
    level:4,
    filter:(req,res)=>{
      if(req.method!=="GET" ||
         req.get("Authorization") ||
         req.get("Cookie") ||
         req.path.startsWith("/admin")){
        return false;
      }

      return compression.filter(req,res);
    }
  })
);


// =================================
// MIDDLEWARE
// =================================



app.use(express.json({ limit: "5mb" }));

// =================================
// HEALTH CHECK API
// =================================

// V146_HEALTH_ENDPOINTS

app.get("/health/live", (req,res)=>{
  res.set("Cache-Control","no-store");

  return res.status(200).json({
    success:true,
    status:"alive"
  });
});

app.get("/health/ready", (req,res)=>{
  res.set("Cache-Control","no-store");

  const ready=
    mongoose.connection.readyState===1 &&
    !getTrafficStatus().draining;

  return res.status(ready?200:503).json({
    success:ready,
    status:ready?"ready":"unavailable"
  });
});

app.get("/", (req, res) => {
  res.status(200).json({
    success: true,
    message: "ORGANIGO Backend is Running!",
    database:
    mongoose.connection.readyState === 1
    ? "MongoDB Connected"
    : "MongoDB Disconnected",
  });
});

// =================================
// API ROUTES
// =================================

// AUTHENTICATION
app.use("/api/branding", require("./routes/branding"));

// V147 WEBSITE CONTENT MANAGEMENT
app.use("/api/website-content", require("./routes/websiteContent"));
app.use("/api/auth", require("./routes/Auth"));

// CUSTOMER
app.use("/api/customer", require("./routes/Customer"));
app.use("/api/super-admin/customers", require("./routes/ownerCustomers"));

// ADDRESSES
app.use("/api/ola-maps", require("./routes/olaMaps"));
app.use("/api/addresses", require("./routes/Addresses"));

// DELIVERY SETTINGS
app.use(
  "/api/delivery-settings",
  require("./routes/DeliverySettings")
);

// ORDERS
app.use("/api/licenses", require("./routes/licenses"));
app.use("/api/commerce", require("./routes/commerce"));
app.use("/api/orders", require("./routes/Order"));
app.use("/api/riders", require("./routes/riders"));
app.use("/api/vendor-desk", require("./routes/vendorDesk"));
app.use("/api/rider-finance", require("./routes/riderFinance"));

// PRODUCTS
app.use("/api/products", require("./routes/products"));
app.use("/api/product-images", require("./routes/productImages"));
app.use("/api/cloud-images", require("./routes/cloudImages"));
app.use("/api/media", require("./modules/media/routes/media"));

// CATEGORIES
app.use("/api/categories", require("./routes/categories"));

// ORGANIZATIONS - NEW SAAS MODULE

app.use( "/api/organizations", require("./routes/organizations") );
app.use("/api/organizations", require("./routes/branches"));
app.use("/api/super-admin/organizations", require("./routes/superAdminOrganizations"));
app.use("/api/super-admin/cities", require("./routes/cities"));
app.use("/api/super-admin/finance", require("./modules/accounting/routes/finance"));
app.use(
  "/api/super-admin/monitoring",
  require("./routes/systemMonitoring")
);
app.use("/api/store-admins", require("./routes/storeAdmins"));
app.use("/api/kitchens", require("./routes/kitchens"));
app.use("/api/subscription-offers", require("./routes/subscriptionOffers"));
app.use("/api/subscriptions", require("./routes/subscriptions"));
app.use("/api/employee-access", require("./routes/employeeAccess"));
app.use("/api/department-reports", require("./routes/departmentReports"));
app.use("/api/support", require("./routes/support"));
app.use("/api/notifications/push",require("./routes/webPush"));
app.use("/api/notifications", require("./routes/notifications"));

// =================================
// 404 - ROUTE NOT FOUND
// =================================

app.use((req, res) => {
  res.status(404).json({
    success: false,
    message: "API route not found.",
  });
});

// =================================
// CENTRAL ERROR HANDLER
// =================================

app.use((err, req, res, next) => {
  console.error("Backend Error:", err.name, err.status || 500);
  
  if (res.headersSent) {
    return next(err);
  }
  
  // Invalid JSON
  if (err.type === "entity.parse.failed") {
    return res.status(400).json({
      success: false,
      message: "Invalid JSON request body.",
    });
  }
  
  // Request body too large
  if (err.type === "entity.too.large") {
    return res.status(413).json({
      success: false,
      message: "Request body is too large.",
    });
  }
  
  res.status(err.status || 500).json({
    success: false,
    message:
    process.env.RENDER || process.env.NODE_ENV === "production"
    ? "Internal server error."
    : err.message || "Something went wrong.",
  });
});

// =================================
// SERVER START
// =================================

let server;

const startServer = async () => {
  try {
    await connectDB();
    
    server = app.listen(PORT, process.env.LOCAL_SANDBOX==="true"?"127.0.0.1":undefined, () => {
      require("./utils/pushWorker").start();
      console.log(`ORGANIGO Server running on port ${PORT}`);
    });

    // V146_HTTP_CONNECTION_PROTECTION

    server.headersTimeout=15000;
    server.requestTimeout=60000;
    server.keepAliveTimeout=65000;
    server.maxHeadersCount=100;

    console.log(
      "HTTP connection protection enabled."
    );

    
  } catch (error) {
    console.error("MongoDB Connection Failed:", error.message);
    process.exit(1);
  }
};

// =================================
// GRACEFUL SHUTDOWN
// =================================


 // V146_BOUNDED_SHUTDOWN

let shuttingDown=false;

const shutdown=async(signal)=>{
  if(shuttingDown)return;

  shuttingDown=true;
  beginDrain();

  console.log(
    signal+" received. Draining ORGANIGO requests..."
  );

  const deadline=setTimeout(()=>{
    console.error("Shutdown deadline exceeded.");

    if(server){
      server.closeAllConnections();
    }

    process.exit(1);
  },30000);

  try{
    if(server){
      await new Promise((resolve,reject)=>{
        server.close(error=>{
          // V146U_SHUTDOWN_PROTECTION

          if(error &&
             error.code!=="ERR_SERVER_NOT_RUNNING"){
            reject(error);
          }else{
            resolve();
          }
        });

        server.closeIdleConnections();
      });
    }

    performanceMonitor.stop();
    await mongoose.disconnect();

    clearTimeout(deadline);

    console.log("ORGANIGO Server shutdown complete.");
    process.exit(0);

  }catch(error){
    clearTimeout(deadline);

    console.error(
      "Shutdown Error:",
      error.name,
      error.code || "UNKNOWN",
      error.message
    );
    process.exit(1);
  }
};

process.on("SIGINT", () => shutdown("SIGINT"));

process.on("SIGTERM", () => shutdown("SIGTERM"));

// =================================
// START APPLICATION
// =================================

startServer();
