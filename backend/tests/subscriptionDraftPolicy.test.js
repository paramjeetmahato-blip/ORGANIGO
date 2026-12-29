"use strict";
const test=require("node:test");
const assert=require("node:assert/strict");
const {validateDraftPolicy,previewDraftSchedule,cutoffAt}=require("../utils/subscriptionDraftPolicy");
const SubscriptionOffer=require("../models/SubscriptionOffer");
const mongoose=require("mongoose");
const policy={category:"DAIRY",entitlements:[7,15,30],maxPauseDays:30,slots:[
  {code:"AM",label:"Morning",start:"06:00",end:"08:00",cutoffDaysBefore:1,cutoffTime:"21:00"}
]};
const offer={department:"Mart",enabled:true,publicationStatus:"DRAFT",allowedFrequencies:["DAILY","ALTERNATE_DAYS","CUSTOM_DAYS","WEEKLY"],allowSkip:true,allowPause:true,schedulePolicy:policy};
const input={startDate:"2027-01-01",frequency:"DAILY",entitlement:7,slotCode:"AM"};
const now=new Date("2026-12-29T00:00:00Z");
const preview=(patch={},offerPatch={})=>previewDraftSchedule({offer:{...offer,...offerPatch},input:{...input,...patch},now});

test("legacy offers remain valid and do not gain an implicit policy",()=>assert.equal(validateDraftPolicy(undefined,"Mart"),null));
test("configured draft policy accepts only compatible category and valid slots",()=>{
  assert.deepEqual(validateDraftPolicy(policy,"Mart"),policy);
  assert.throws(()=>validateDraftPolicy(policy,"Fresh"));
  assert.throws(()=>validateDraftPolicy({...policy,entitlements:[7,7]},"Mart"));
  assert.throws(()=>validateDraftPolicy({...policy,entitlements:[0]},"Mart"));
  assert.throws(()=>validateDraftPolicy({...policy,slots:[policy.slots[0],policy.slots[0]]},"Mart"));
  assert.throws(()=>validateDraftPolicy({...policy,slots:[{...policy.slots[0],cutoffDaysBefore:0,cutoffTime:"06:00"}]},"Mart"));
  assert.throws(()=>validateDraftPolicy({...policy,approved:true},"Mart"));
});
test("single-day skip carries forward the 7th delivery",()=>{
  const result=preview({skipDates:["2027-01-02"]});
  assert.equal(result.scheduled,7);
  assert.equal(result.skipped,1);
  assert.equal(result.completionDate,"2027-01-08");
  assert.equal(result.mode,"DRAFT_PREVIEW");
});
test("alternate-day cadence survives a skip",()=>{
  const result=preview({frequency:"ALTERNATE_DAYS",skipDates:["2027-01-03"]});
  assert.equal(result.completionDate,"2027-01-15");
  assert.equal(result.scheduled,7);
});
test("selected weekdays and overlapping vacations preserve entitlement",()=>{
  const result=preview({frequency:"CUSTOM_DAYS",deliveryDays:[1,2,3,4,5],skipDates:["2027-01-05"],pauses:[{start:"2027-01-04",end:"2027-01-06"},{start:"2027-01-05",end:"2027-01-07"}]});
  assert.equal(result.scheduled,7);
  assert.equal(result.paused,4);
  assert.equal(result.skipped,0);
  assert.equal(result.completionDate,"2027-01-15");
  assert.ok(result.rows.every(r=>![0,6].includes(new Date(r.date+"T00:00:00Z").getUTCDay())));
});
test("undo skip simulation restores completion date without double allocation",()=>{
  assert.equal(preview({skipDates:[]}).completionDate,"2027-01-07");
  assert.equal(preview({skipDates:["2027-01-02"]}).completionDate,"2027-01-08");
});
test("reject unsupported or malformed schedule parameters",()=>{
  for(const patch of [{entitlement:10},{slotCode:"OTHER"},{frequency:"MONTHLY"},{skipDates:["2027-01-02","2027-01-02"]},{frequency:"ALTERNATE_DAYS",skipDates:["2027-01-02"]},{skipDates:["2027-01-31"]},{startDate:"2027-02-30"},{pauses:[{start:"2027-01-02",end:"2027-02-03"}]},{paymentStatus:"PAID"}]) assert.throws(()=>preview(patch));
  assert.throws(()=>preview({skipDates:["2027-01-02"]},{allowSkip:false}));
  assert.throws(()=>preview({pauses:[{start:"2027-01-02",end:"2027-01-02"}]},{allowPause:false}));
  assert.throws(()=>preview({}, {enabled:false}));
  assert.throws(()=>preview({pauses:[{start:"2027-01-02",end:"2027-01-20"},{start:"2027-01-20",end:"2027-02-01"}]}),/Combined pause/);
});
test("cut-off is Asia/Kolkata server time, not browser time",()=>{
  assert.equal(cutoffAt("2027-01-01",policy.slots[0]),"2026-12-31T15:30:00.000Z");
  assert.throws(()=>previewDraftSchedule({offer,input,now:new Date("2026-12-31T15:30:00Z")}),/cut-off/);
  assert.equal(previewDraftSchedule({offer,input,now:new Date("2026-12-31T15:29:59Z")}).scheduled,7);
});
function model(overrides={}){
  const id=()=>new mongoose.Types.ObjectId();
  return new SubscriptionOffer({organizationId:id(),branchId:id(),productId:id(),storePriceId:id(),updatedBy:id(),department:"Mart",...overrides});
}
test("model keeps old drafts valid; validates new policy without activating payments", async()=>{
  await model().validate();
  await model({schedulePolicy:policy}).validate();
  await assert.rejects(model({schedulePolicy:{...policy,active:true}}).validate());
  await assert.rejects(model({publicationStatus:"ACTIVE",schedulePolicy:policy}).validate());
  await assert.rejects(model({paymentMode:"PREPAID",schedulePolicy:policy}).validate());
});
