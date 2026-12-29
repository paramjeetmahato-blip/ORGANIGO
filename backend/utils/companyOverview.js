// Read-only placed-order cohorts. Not a revenue recognition or settlement engine.
const DAY=86400000, OFFSET=19800000;
const datePattern=/^\d{4}-\d{2}-\d{2}$/;
function date(value){
  if(typeof value!=="string"||!datePattern.test(value))throw new Error("Invalid date.");
  const day=Date.parse(value+"T00:00:00Z");
  if(!Number.isFinite(day)||new Date(day).toISOString().slice(0,10)!==value)throw new Error("Invalid date.");
  return day-OFFSET;
}
function overviewRange(query,now=new Date()){
  const today=new Date(now.getTime()+OFFSET).toISOString().slice(0,10);
  const from=query.from??today,to=query.to??today;
  const start=date(from),end=date(to)+DAY;
  if(end<=start||end-start>93*DAY||to>today)throw new Error("Select up to 93 days, ending today or earlier.");
  const city=query.city??"",branch=query.branch??"";
  if(typeof city!=="string"||city.length>90||typeof branch!=="string"||(branch&&!/^[a-f0-9]{24}$/i.test(branch)))throw new Error("Invalid scope.");
  return {from,to,start:new Date(start),end:new Date(end),city,branch};
}
const count=condition=>({$sum:{$cond:[condition,1,0]}});
const total=condition=>({$sum:{$cond:[condition,{$ifNull:["$total",0]},0]}});
const completed={$eq:["$status","Delivered"]};
const cancelled={$eq:["$status","Cancelled"]};
const cash={$in:["$paymentMethod",["Cash on Delivery","COD"]]};
const paid={$eq:["$paymentStatus","Paid"]};
const eligible={$and:[{$ne:["$paymentMethod","Cashfree Sandbox"]},{$ne:["$status","Cancelled"]}]};
function overviewPipeline(range,branchIds){
  const match={orderDate:{$gte:range.start,$lt:range.end}};
  if(branchIds)match["store.branchId"]={$in:branchIds};
  const due={$and:[cash,completed,{$in:["$paymentStatus",["Pending","Pending - Cash on Delivery"]]}]};
  const collected={$and:[cash,paid,eligible]};
  return [
    {$match:match},
    {$facet:{
      summary:[{$group:{_id:null,orders:{$sum:1},completed:count(completed),cancelled:count(cancelled),
        open:count({$not:[{$or:[completed,cancelled]}]}),
        deliveredOrderValue:total({$and:[completed,eligible]}),
        codCollected:total(collected),codDue:total(due),
        sandboxOrders:count({$eq:["$paymentMethod","Cashfree Sandbox"]})}},{$project:{_id:0}}],
      stores:[{$group:{_id:{$ifNull:["$store.branchId",{$ifNull:["$store.code","legacy"]}]},
        name:{$first:{$ifNull:["$store.name",{$ifNull:["$store.code","Unassigned legacy orders"]}]}},
        orders:{$sum:1},codCollected:total(collected),codDue:total(due)}},
        {$sort:{orders:-1,_id:1}},{$limit:100}]
    }}
  ];
}
const emptyOverview=()=>({orders:0,completed:0,cancelled:0,open:0,deliveredOrderValue:0,codCollected:0,codDue:0,sandboxOrders:0});
module.exports={overviewRange,overviewPipeline,emptyOverview};
