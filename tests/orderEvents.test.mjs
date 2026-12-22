import { test } from "node:test";
import assert from "node:assert/strict";
import { changes, paymentLabel } from "../src/utils/orderEvents.mjs";
const o = { orderId: "104", status: "Packed", paymentMethod: "COD", paymentStatus: "Pending - Cash on Delivery" };
test("initial load and GPS-only updates stay quiet", () => {
  assert.deepEqual(changes(null,[o]), []);
  assert.deepEqual(changes([o],[{...o,riderLocation:{latitude:22}}]), []);
});
test("assignment and dispatch reach the relevant views", () => {
  assert.match(changes([], [o], "Rider")[0], /Assigned to you/);
  assert.match(changes([], [o], "Admin")[0], /New order/);
  assert.match(changes([o],[{...o,riderId:"r",status:"Out for Delivery"}])[0], /Out for Delivery.*Rider assigned/);
});
test("delivery and collection are separate", () => {
  const delivered = {...o,status:"Delivered"};
  assert.equal(paymentLabel(o),"Pay cash on delivery");
  assert.equal(paymentLabel(delivered),"Cash receipt unconfirmed");
  assert.equal(paymentLabel({...delivered,paymentMethod:"Cash on Delivery",paymentStatus:"Pending"}),"Cash receipt unconfirmed");
  assert.deepEqual(changes([o],[{...delivered,paymentStatus:"Paid"}]),["104 · Delivered · Cash collected"]);
  assert.match(changes([delivered],[{...delivered,paymentStatus:"Paid"}])[0], /Cash collected/);
  assert.equal(paymentLabel({...o,status:"Cancelled"}),"Cancelled");
  assert.equal(paymentLabel({...o,paymentMethod:"Cashfree Sandbox",paymentStatus:"Paid"}),"Paid");
});
