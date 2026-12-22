// Rasterise text with the browser's fonts so Hindi addresses and the rupee symbol survive export.
export function pdfPages(images) {
  const parts=[], offsets=[0];
  let length=0;
  function push(data) {
    const bytes=typeof data==="string"?new TextEncoder().encode(data):data;
    parts.push(bytes);
    length+=bytes.length;
  }
  function object(id,body,stream) {
    offsets[id]=length;
    push(id+" 0 obj\n<< "+body+" >>\n");
    if(stream){ push("stream\n"); push(stream); push("\nendstream\n"); }
    push("endobj\n");
  }
  push("%PDF-1.4\n");
  object(1,"/Type /Catalog /Pages 2 0 R");
  object(2,"/Type /Pages /Count "+images.length+" /Kids ["+images.map((_,i)=>(3+i*3)+" 0 R").join(" ")+"]");
  images.forEach((image,i)=>{
    const id=3+i*3;
    object(id,"/Type /Page /Parent 2 0 R /MediaBox [0 0 595 842] /Resources << /XObject << /Bill "+(id+1)+" 0 R >> >> /Contents "+(id+2)+" 0 R");
    object(id+1,"/Type /XObject /Subtype /Image /Width 1190 /Height 1684 /ColorSpace /DeviceRGB /BitsPerComponent 8 /Filter /DCTDecode /Length "+image.length,image);
    const draw="q 595 0 0 842 0 0 cm /Bill Do Q";
    object(id+2,"/Length "+draw.length,draw);
  });
  const start=length;
  push("xref\n0 "+offsets.length+"\n0000000000 65535 f \n");
  for(const n of offsets.slice(1)) push(String(n).padStart(10,"0")+" 00000 n \n");
  push("trailer\n<< /Size "+offsets.length+" /Root 1 0 R >>\nstartxref\n"+start+"\n%%EOF");
  return new Blob(parts,{type:"application/pdf"});
}

export function downloadBill(order) {
  const canvas=document.createElement("canvas");
  canvas.width=1190;
  canvas.height=1684;
  const ctx=canvas.getContext("2d");
  const images=[];
  const money=n=>"₹"+Number(n).toFixed(2);
  let y;
  function finish(){
    images.push(Uint8Array.from(atob(canvas.toDataURL("image/jpeg",0.94).split(",")[1]),c=>c.charCodeAt(0)));
  }
  function page(){
    ctx.fillStyle="white";
    ctx.fillRect(0,0,1190,1684);
    ctx.fillStyle="#086737";
    ctx.font="bold 44px sans-serif";
    ctx.fillText("ORGANIGO",72,95);
    ctx.font="24px sans-serif";
    ctx.fillText("Order bill  /  "+(images.length+1),880,95);
    ctx.fillText(order.invoiceId||order.orderId,72,144);
    y=215;
  }
  function line(label,value="",bold=false){
    const font=(bold?"bold ":"")+"26px sans-serif";
    ctx.font=font;
    let text="";
    function flush(){
      if(y>1590){ finish(); page(); ctx.font=font; }
      ctx.fillStyle=bold?"#086737":"#213c32";
      ctx.fillText(text,72,y);
      text="";
      y+=44;
    }
    for(const c of String(label)){
      if(ctx.measureText(text+c).width>805) flush();
      text+=c;
    }
    flush();
    ctx.textAlign="right";
    ctx.fillText(value,1118,y-44,220);
    ctx.textAlign="left";
  }
  page();
  line(order.store?.name||"ORGANIGO",new Date(order.createdAt).toLocaleDateString("en-IN"),true);
  if(order.store?.address) line(order.store.address);
  line("Order "+order.orderId);
  line([order.customer.name,order.customer.address,order.customer.city,order.customer.pincode].filter(Boolean).join(", "));
  line(order.paymentMethod+" · "+order.paymentStatus);
  if(order.paymentReference) line("Receipt "+order.paymentReference);
  if(order.refundId) line(order.refundId+" · "+order.refundStatus);
  line("Items","Amount",true);
  for(const i of order.items) line(i.name+" "+(i.unit||"")+(i.hsn?" · HSN "+i.hsn:"")+" · "+i.quantity+" × "+money(i.price),money(i.quantity*i.price));
  const bill=order.charges;
  if(bill) for(const [key,label] of Object.entries({subtotal:"Subtotal",delivery:"Delivery",packing:"Packing",handling:"Handling",
    platform:"Platform fee",discount:bill.firstApplied?"First order savings":"Coupon savings",gst:"GST on fees ("+(bill.gstBps/100)+"%)",tip:"Tip",donation:"Donation"}))
    if(bill[key] || key==="delivery") line(label,(key==="discount"?"−":"")+money(bill[key]/100));
  line("Order total",money(order.total),true);
  line(order.status+" · Order summary only");
  finish();
  const link=document.createElement("a");
  link.href=URL.createObjectURL(pdfPages(images));
  link.download=(order.invoiceId||order.orderId)+".pdf";
  link.click();
  setTimeout(()=>URL.revokeObjectURL(link.href),60000);
}
