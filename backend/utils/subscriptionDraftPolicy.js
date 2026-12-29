"use strict";

const { nextDeliveryDate } = require("./subscriptionSchedule");
const CATEGORIES = ["DAIRY", "PRODUCE", "MEALS"];
const DAY = 86400000;
const IST = 330 * 60000;
const fail = message => { throw new Error(message); };
const object = (value, keys, message) => {
  if (!value || typeof value !== "object" || Array.isArray(value) ||
      ![Object.prototype, null].includes(Object.getPrototypeOf(value)) ||
      Object.keys(value).some(k => !keys.includes(k))) fail(message);
};
const integer = (v, min, max) => Number.isSafeInteger(v) && v >= min && v <= max;
const clock = value => {
  if (typeof value !== "string" || !/^([01]\d|2[0-3]):[0-5]\d$/.test(value)) fail("Use HH:mm for slot and cut-off times.");
  const [h,m] = value.split(":").map(Number);
  return h * 60 + m;
};
function date(value) {
  if (typeof value !== "string" || !/^\d{4}-\d{2}-\d{2}$/.test(value)) fail("Use YYYY-MM-DD for dates.");
  const ms = Date.parse(value + "T00:00:00.000Z");
  if (!Number.isFinite(ms) || new Date(ms).toISOString().slice(0,10) !== value) fail("Invalid calendar date.");
  return ms;
}
const key = ms => new Date(ms).toISOString().slice(0,10);

function validateDraftPolicy(policy, department) {
  if (policy === null || policy === undefined) return null;
  object(policy, ["category","entitlements","slots","maxPauseDays"], "Unsupported schedule policy field.");
  const { category, entitlements, slots, maxPauseDays } = policy;
  // Kitchen meal subscriptions stay separate; produce/dairy may be sold by grocery partners.
  if (!CATEGORIES.includes(category) ||
      (department === "Kitchen" && category !== "MEALS" && category !== "PRODUCE") ||
      (department === "Fresh" && category !== "PRODUCE") ||
      (department === "Mart" && category === "MEALS") ||
      !["Fresh","Kitchen","Mart"].includes(department)) fail("Category is incompatible with the product department.");
  if (!Array.isArray(entitlements) || entitlements.length < 1 || entitlements.length > 12 ||
      entitlements.some(n => !integer(n,1,365)) || new Set(entitlements).size !== entitlements.length) fail("Select distinct delivery counts between 1 and 365.");
  if (!integer(maxPauseDays,1,90)) fail("Pause duration must be between 1 and 90 days.");
  if (!Array.isArray(slots) || slots.length < 1 || slots.length > 8) fail("Configure between one and eight delivery slots.");
  const used = new Set();
  const cleanSlots = slots.map(slot => {
    object(slot,["code","label","start","end","cutoffDaysBefore","cutoffTime"],"Unsupported delivery slot field.");
    const {code,label,start,end,cutoffDaysBefore,cutoffTime} = slot;
    if (typeof code !== "string" || !/^[A-Z][A-Z0-9_]{0,23}$/.test(code) || used.has(code)) fail("Use distinct slot codes (uppercase letters, numbers and underscores).");
    used.add(code);
    if (typeof label !== "string" || !label.trim() || label.trim().length > 60) fail("Enter a slot label up to 60 characters.");
    const startMinutes = clock(start);
    if (clock(end) <= startMinutes) fail("Delivery slot must end after it starts.");
    const cutoff = clock(cutoffTime);
    if (!integer(cutoffDaysBefore,0,1) || (cutoffDaysBefore === 0 && cutoff >= startMinutes)) fail("Cut-off must be before delivery starts.");
    return {code,label:label.trim(),start,end,cutoffDaysBefore,cutoffTime};
  });
  return {category,entitlements:[...entitlements].sort((a,b)=>a-b),slots:cleanSlots,maxPauseDays};
}

function cutoffAt(day, slot) {
  return new Date(date(day) - slot.cutoffDaysBefore * DAY + clock(slot.cutoffTime) * 60000 - IST).toISOString();
}

// Simulation only: no reservation, price confirmation, payment, or order is created.
function previewDraftSchedule(args) {
  if (args.offer?.publicationStatus !== "DRAFT") fail("Enable and save the subscription draft first.");
  return calculateSchedule(args);
}
function calculateSchedule({offer, input, now = new Date()}) {
  if (!offer || offer.enabled !== true) fail("Subscription offer unavailable.");
  const policy = validateDraftPolicy(offer.schedulePolicy, offer.department);
  if (!policy) fail("Save a schedule policy first.");
  object(input,["startDate","frequency","deliveryDays","entitlement","slotCode","skipDates","pauses"],"Unsupported schedule preview field.");
  const {startDate,frequency,deliveryDays=[],entitlement,slotCode,skipDates=[],pauses=[]} = input;
  const nowMs = now.getTime();
  if (!Number.isFinite(nowMs)) fail("Invalid server clock.");
  const start = date(startDate);
  const today = date(key(nowMs + IST));
  if (start < today || start > today + 365 * DAY) fail("Choose a start date within the next year.");
  if (!offer.allowedFrequencies.includes(frequency)) fail("Frequency not configured.");
  if (!policy.entitlements.includes(entitlement)) fail("Delivery count not configured.");
  const slot = policy.slots.find(s=>s.code===slotCode);
  if (!slot) fail("Delivery slot not configured.");
  if (!Array.isArray(skipDates) || skipDates.length > 90 || new Set(skipDates).size !== skipDates.length || (skipDates.length && !offer.allowSkip)) fail("Invalid or unsupported skips.");
  if (!Array.isArray(pauses) || pauses.length > 12 || (pauses.length && !offer.allowPause)) fail("Invalid or unsupported pauses.");
  const validateRange = day => {
    const ms = date(day);
    if (ms < start || ms > start + 3660 * DAY) fail("Preview date outside the schedule horizon.");
    return ms;
  };
  const skips = new Set(skipDates.map(day => {validateRange(day);return day;}));
  const pauseRanges = pauses.map(range=>{
    object(range,["start","end"],"Invalid pause range.");
    const from=validateRange(range.start),to=validateRange(range.end);
    if (to < from || (to-from)/DAY + 1 > policy.maxPauseDays) fail("Invalid pause duration.");
    return [from,to];
  });
  // Overlapping/adjacent ranges cannot be used to evade the configured pause limit.
  const merged=[];
  for(const [from,to] of [...pauseRanges].sort((a,b)=>a[0]-b[0])){
    const previous=merged.at(-1);
    if(previous && from<=previous[1]+DAY) previous[1]=Math.max(previous[1],to);
    else merged.push([from,to]);
  }
  if(merged.some(([from,to])=>(to-from)/DAY+1>policy.maxPauseDays)) fail("Combined pause exceeds the configured duration.");
  const rows=[];
  const encountered=new Set();
  let scheduled=0, afterDate=null;
  const endDate=key(start+3660*DAY);
  while(scheduled<entitlement) {
    const day=nextDeliveryDate({startDate,endDate,frequency,deliveryDays,afterDate});
    if(!day) fail("Schedule exceeds the supported preview horizon.");
    afterDate=day;
    const time=date(day);
    const paused=pauseRanges.some(([from,to])=>time>=from&&time<=to);
    const skipped=skips.has(day);
    if(skipped) encountered.add(day);
    const cutoff=cutoffAt(day,slot);
    const cutoffPassed=nowMs>=Date.parse(cutoff);
    if (cutoffPassed) fail("A scheduled delivery has passed its cut-off. Choose a later start date.");
    const status=paused?"PAUSED":skipped?"SKIPPED":"SCHEDULED";
    if(status==="SCHEDULED") scheduled++;
    rows.push({date:day,status,slotCode,cutoffAt:cutoff});
  }
  if (encountered.size!==skips.size) fail("A skipped date is not part of this preview schedule.");
  if (pauseRanges.some(([from,to])=>!rows.some(row=>row.status==="PAUSED"&&date(row.date)>=from&&date(row.date)<=to))) fail("Pause range does not affect any scheduled delivery.");
  return {
    mode:"DRAFT_PREVIEW",timezone:"Asia/Kolkata",entitlement,
    scheduled,skipped:rows.filter(r=>r.status==="SKIPPED").length,
    paused:rows.filter(r=>r.status==="PAUSED").length,
    completionDate:rows.at(-1).date,rows
  };
}

module.exports={validateDraftPolicy,previewDraftSchedule,calculateSchedule,cutoffAt};
