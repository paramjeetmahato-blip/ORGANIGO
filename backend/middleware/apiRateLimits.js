
const {rateLimit}=require("express-rate-limit");

// V146_INTELLIGENT_RATE_LIMITS

function createLimiter(name,limit,authenticated=false){

  const limiter=rateLimit({
    windowMs:60000,
    limit,
    identifier:name,
    standardHeaders:"draft-8",
    legacyHeaders:false,
    ...(authenticated?{
      keyGenerator:req=>"customer:"+req.user.userId
    }:{}),

    handler:(req,res)=>{
      res.set("Cache-Control","no-store");

      return res.status(429).json({
        success:false,
        code:"RATE_LIMIT_EXCEEDED",
        message:"Too many requests. Please try again shortly."
      });
    }
  });

  if(!authenticated)return limiter;

  return function(req,res,next){
    if(!req.user?.userId){
      return res.status(401).json({
        success:false,
        message:"Authentication required."
      });
    }

    return limiter(req,res,next);
  };
}

// V146_BROWSING_LIMITS

// V146_RECOVERY_LIMITS

module.exports={
  checkoutCapabilitiesLimiter:createLimiter(
    "checkout-capabilities",30,true
  ),

  checkoutStatusLimiter:createLimiter(
    "checkout-status",60,true
  ),

  checkoutCloseLimiter:createLimiter(
    "checkout-close",10,true
  ),

  productBrowseLimiter:createLimiter(
    "product-browse",300
  ),

  partnerBrowseLimiter:createLimiter(
    "partner-browse",120
  ),

  guestCartLimiter:createLimiter(
    "guest-cart",60
  ),

  cartReadLimiter:createLimiter(
    "customer-cart-read",120,true
  ),

  cartWriteLimiter:createLimiter(
    "customer-cart-write",120,true
  ),

  quoteLimiter:createLimiter(
    "customer-quote",60,true
  ),

  orderSubmitLimiter:createLimiter(
    "customer-order-submit",10,true
  )
};
