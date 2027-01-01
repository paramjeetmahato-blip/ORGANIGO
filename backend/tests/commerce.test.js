const test=require("node:test");
const assert=require("node:assert/strict");
const {normalize,bill,Cart,moveStock,catalog}=require("../config/commerce");
const {verifiedRefund}=require("../config/refunds");
const Price=require("../models/StorePrice");
const Inventory=require("../modules/inventory/models/Inventory");
function mockInventoryHold(t,session,expectedId,expectedOrganization){
 const mongoose=require("mongoose");
 const connection=mongoose.connection;
 const old=Object.getOwnPropertyDescriptor(connection,"db");
 const state={hold:false,reads:0,error:null};
 Object.defineProperty(connection,"db",{configurable:true,writable:true,value:{
  collection(name){
   assert.equal(name,"inventories");
   return {async findOne(query,options){
    state.reads++;
    assert.equal(String(query._id),String(expectedId));
    assert.equal(String(query.organizationId),String(expectedOrganization));
    assert.equal(options.session,session);
    assert.deepEqual(options.projection,{financeStockHold:1});
    if(state.error)throw state.error;
    return {financeStockHold:state.hold};
   }};
  }
 }});
 t.after(()=>{if(old)Object.defineProperty(connection,"db",old);else delete connection.db;});
 return state;
}
const id="abcdef0123456789abcdef01";
const product={productId:id,quantity:2,price:49.99};

test("merge packs, reject invalid quantities and duplicates over the limit",()=>{
  assert.deepEqual(normalize([product,{...product,productId:id.toUpperCase()}]),[{productId:id,quantity:4}]);
  for(const quantity of [0,-1,0.5,99,"3"]) assert.throws(()=>normalize([product,{...product,quantity}]));
});
test("service charges, fee tax rounding, donation, tip and coupon in paise",()=>{
  const rules={delivery:1000,perKm:200,freeAbove:10000,packing:300,handling:200,platform:50,
    gstBps:1800,coupon:"SAVE",discount:1000};
  const b=bill([product],rules,1.25,{tip:2000,donation:100,coupon:"save",total:1});
  assert.equal(b.delivery,1250);
  assert.equal(b.gst,324);
  assert.equal(b.total,13222);
  assert.equal(bill([{price:100,quantity:1}],rules,9).delivery,0);
  for(const extras of [{coupon:"BAD"},{tip:-1},{donation:5},{tip:1.25}]) assert.throws(()=>bill([product],rules,1,extras));
});
test("default charges preserve existing prices",()=>assert.equal(bill([product],{},0).total,9998));
test("store prices require integer paise, cannot exceed MRP",async()=>{
  const item=new Price({organizationId:id,branchId:id,productId:id,updatedBy:id,purchasePaise:2100,mrpPaise:3000,sellingPaise:2900});
  await item.validate();
  for(const price of [3001,-1,11.7]){item.sellingPaise=price;await assert.rejects(item.validate())}
});
test("same product in two branches uses only that store's stock and prices",async t=>{
  const query=callback=>q=>({
    session:async()=>callback(q),
    then:(resolve,reject)=>
      Promise.resolve().then(()=>callback(q)).then(resolve,reject)
  });
  t.mock.method(Price,"find",query(q=>q.branchId==="empty"?[]:[{productId:id,sellingPaise:q.branchId==="a"?2700:2800,mrpPaise:3000,purchasePaise:2200}]));
  t.mock.method(Inventory,"find",query(q=>[{productId:id,stockUnit:"PIECE",quantityOnHand:q.branchId==="a"?4:2}]));
  const list=branchId=>catalog([{_id:id,price:100,stock:700}],{scope:branchId,filter:{branchId}});
  const [a]=await list("a"), [b]=await list("b");
  assert.deepEqual([a.price,a.stock,b.price,b.stock],[27,4,28,2]);
  assert.equal(a.purchasePaise,undefined);
  assert.deepEqual(await list("empty"),[]);

  const session = {};
  const [transactionRow] = await catalog(
    [{_id:id,price:100,stock:700}],
    {scope:"a",filter:{branchId:"a"}},
    session
  );

  assert.equal(transactionRow.price,27);
  assert.equal(transactionRow.stock,4);
  assert.equal(transactionRow.purchasePaise,undefined);

});
test("branch stock decrement is conditional and release uses saved scope",async t=>{
  let qty=2;
  const session={inTransaction:()=>true}, movements=[];
  const held=mockInventoryHold(t,session,id,id);
  t.mock.method(Inventory,"findOneAndUpdate",async(q,c,options)=>{
    assert.equal(q.branchId,id);
    assert.equal(q.organizationId,id);
    assert.equal(options.session,session);
    assert.equal(options.returnDocument,"before");
    if(q.quantityOnHand?.$gte>qty)return null;
    const before=qty;
    qty+=c.$inc.quantityOnHand;
    return {_id:id,organizationId:id,branchId:id,productId:id,stockUnit:"PIECE",quantityOnHand:before};
  });
  t.mock.method(require("../modules/inventory/models/StockMovement"),"create",async(rows,options)=>{
    assert.equal(options.session,session); movements.push(...rows); return rows;
  });
  const order={_id:id,store:{branchId:id,organizationId:id},items:[product]};
  await moveStock(order,-1,session);
  await assert.rejects(moveStock(order,-1,session));
  await moveStock(order,1,session);
  assert.equal(qty,2);
  assert.equal(held.reads,2);
  assert.deepEqual(movements.map(m=>[m.movementType,m.previousStock,m.newStock,m.referenceId]),[
    ["ORDER",2,0,id],["ORDER_CANCELLATION",0,2,id]]);
  await assert.rejects(moveStock(order,-1,{}),/transaction/);
});
test("refund confirmation must match order, amount, reference and currency",()=>{
  const order={orderId:"ABC",refundId:"REF",total:49.99};
  const data={order_id:"ABC",refund_id:"REF",refund_amount:49.99,refund_currency:"INR",cf_refund_id:"1",refund_status:"SUCCESS"};
  assert.equal(verifiedRefund(order,data),"SUCCESS");
  for(const key of Object.keys(data)) assert.throws(()=>verifiedRefund(order,{...data,[key]:""}));
});
test("cart identities are account and store scoped with version checks",()=>{
  assert.ok(Cart.schema.options.optimisticConcurrency);
  assert.ok(Cart.schema.indexes().some(([keys,opts])=>keys.userId && keys.scope && opts.unique));
});
test("PDF cross-reference offsets point to each page and image",async()=>{
  const {pdfPages}=await import("../../src/utils/orderBill.js");
  const bytes=Buffer.from(await pdfPages([Uint8Array.of(255,216),Uint8Array.of(255,217)]).arrayBuffer());
  const pdf=bytes.toString("latin1");
  assert.match(pdf,/\/Count 2/);
  const start=Number(pdf.split("startxref\n")[1].split("\n")[0]);
  assert.equal(pdf.slice(start,start+4),"xref");
  pdf.slice(start).split("\n").slice(3,11).forEach((row,i)=>{
    assert.ok(pdf.slice(Number(row.slice(0,10))).startsWith((i+1)+" 0 obj"));
  });
});

test("Welcome discount, coupon priority and free delivery boundaries",()=>{
  const rules={firstAbove:50000,firstBps:2000,delivery:2500,freeAbove:100000,packing:500,coupon:"SAVE",discount:15000};
  const total=(price,first=true,extras={})=>bill([{price,quantity:1}],rules,0,extras,first);
  assert.equal(total(500).discount,0);
  assert.equal(total(500.01).discount,10000);
  assert.equal(total(600,true,{coupon:"save"}).discount,15000);
  assert.equal(total(999.99).delivery,2500);
  const b=total(1000,true,{coupon:"SAVE"});
  assert.equal(b.total,80500);
  assert.equal(b.firstApplied,true);
  assert.equal(b.coupon,"");
  assert.equal(total(1000,false,{firstOrder:true}).discount,0);
  assert.throws(()=>bill([product],{firstBps:10001},0));
});
