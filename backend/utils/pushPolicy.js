const crypto=require("node:crypto");
const hash=s=>crypto.createHash("sha256").update(s).digest("hex");
function key(){
  if(!/^[a-f0-9]{64}$/i.test(process.env.PUSH_TOKEN_KEY||""))throw Error("Missing push encryption key");
  return Buffer.from(process.env.PUSH_TOKEN_KEY,"hex");
}
function seal(value){
  const iv=crypto.randomBytes(12),cipher=crypto.createCipheriv("aes-256-gcm",key(),iv);
  const data=Buffer.concat([cipher.update(value,"utf8"),cipher.final()]);
  return Buffer.concat([iv,cipher.getAuthTag(),data]).toString("base64");
}
function open(value){
  const b=Buffer.from(value,"base64"),dec=crypto.createDecipheriv("aes-256-gcm",key(),b.subarray(0,12));
  dec.setAuthTag(b.subarray(12,28));
  return Buffer.concat([dec.update(b.subarray(28)),dec.final()]).toString("utf8");
}
const destinations=["/shop","/fresh","/mart","/kitchen","/kitchen?view=own","/kitchen?view=restaurants","/my-orders","/account"];
const audiences=["eligible","customer","Harvest","Feast","Mart","canteen","restaurant","grocery","subscription"];
function invalid(){throw Object.assign(Error("Check notification fields and confirmation."),{status:400})}
function content(body){
  const {title,message,url,image="",topic,audience,customer,requestId}=body;
  if(![title,message].every((v,i)=>typeof v==="string"&&v.trim()&&v.length<=[70,180][i]&&!/[\x00-\x1F]|https?:\/\/|www\.|\d{10}|-?\d{1,3}\.\d{4,}|\b(?:otp|password|order id|order number)\b/i.test(v)))invalid();
  if(!destinations.includes(url)||!audiences.includes(audience)||!["offers","products","canteen"].includes(topic)||
     typeof requestId!=="string"||!/^[a-f\d-]{36}$/i.test(requestId)||body.confirm!==true)invalid();
  if(typeof image!=="string"||image.length>200||(image && !/^\/categories\/[\w-]+\.(webp|jpg|png)$/i.test(image)))invalid();
  if(audience==="customer"&&(typeof customer!=="string"||!/^[a-f\d]{24}$/i.test(customer)))invalid();
  const due=body.due?new Date(body.due):new Date();
  if(!Number.isFinite(+due)||+due<Date.now()-60000||+due>Date.now()+30*86400000)invalid();
  return {title:title.trim(),message:message.trim(),url,image,topic,audience,requestId,due,...(audience==="customer"?{customer}:{})};
}
// A single explicit promotional choice updates only commercial topics.
function promotionUpdate(body){
  if(!body||typeof body!=="object"||Array.isArray(body)||Object.keys(body).length!==1||typeof body.enabled!=="boolean")invalid();
  return {offers:body.enabled,products:body.enabled,canteen:body.enabled};
}
const statuses={"Order Placed":"Order received",Confirmed:"Order confirmed",Preparing:"Your order is being prepared",Packed:"Order packed","Out for Delivery":"Out for delivery",Delivered:"Order delivered",Cancelled:"Order cancelled"};
function orderEvents(order){
  const events=[];
  function add(key,title,at){
    if(title&&at)events.push({key:"order:"+order._id+":"+key,title,at:new Date(at),topic:"orders",url:"/my-orders",message:"Open ORGANIGO to view the update."});
  }
  for(const row of order.statusHistory||[])if(Object.hasOwn(statuses,row.status))add(row.status,statuses[row.status],row.updatedAt);
  if(Object.hasOwn(statuses,order.status)&&!events.some(e=>e.key.endsWith(":"+order.status)))
    add(order.status,statuses[order.status],order.updatedAt);
  if(order.riderId&&order.riderAssignedAt)add("rider:"+Number(order.riderAssignedAt),"Delivery partner assigned",order.riderAssignedAt);
  if(order.refundStatus)add("refund:"+order.refundStatus,"Refund status updated",order.refundedAt||order.updatedAt);
  return events;
}
module.exports={hash,seal,open,orderEvents,content,destinations,promotionUpdate};
