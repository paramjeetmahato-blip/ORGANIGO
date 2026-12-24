
"use strict";

// V146S_CHECKOUT_TRAFFIC

function isCheckoutTraffic(req){
  const path=req.path
    .toLowerCase()
    .replace(/[/]+$/,"");

  const parts=path.split("/").filter(Boolean);

  if(parts[0]!=="orders")return false;

  if(req.method==="POST"){
    return parts.length===1 ||
      (
        parts.length===3 &&
        parts[1]==="checkout-close"
      );
  }

  if(req.method==="GET"){
    return (
      parts.length===2 &&
      parts[1]==="checkout-capabilities"
    ) || (
      parts.length===3 &&
      parts[1]==="checkout-status"
    );
  }

  return false;
}

module.exports={isCheckoutTraffic};
