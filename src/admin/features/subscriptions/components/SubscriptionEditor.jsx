import { useEffect, useRef, useState } from "react";
import API from "../../../../services/api";
import "../styles/SubscriptionEditor.css";
import { getToken } from "../../../../utils/auth";

const FREQUENCIES = [
  ["DAILY", "Daily"],
  ["ALTERNATE_DAYS", "Alternate days"],
  ["WEEKLY", "Weekly"],
  ["MONTHLY", "Monthly"],
  ["CUSTOM_DAYS", "Custom days"]
];

async function request(path, body, signal, method = body ? "PUT" : "GET") {
  const token = getToken();

  if (!token) throw new Error("Login required.");

  const response = await fetch(
    API + "/api/subscription-offers" + path,
    {
      method,
      cache: "no-store",
      signal,
      headers: {
        Authorization: "Bearer " + token,
        "Content-Type": "application/json"
      },
      body: body ? JSON.stringify(body) : undefined
    }
  );

  const data = await response.json();

  if (getToken() !== token) {
    throw new Error("Session changed. Reload this page.");
  }

  if (!response.ok || data.success !== true) {
    throw Object.assign(
      new Error(data.message || "Request failed."),
      { status: response.status }
    );
  }

  return data;
}

function configuration(offer) {
  return {
    expectedVersion: offer?.__v ?? null,
    pricingMode: offer?.pricingMode ?? "DYNAMIC",
    purchaseMode: offer?.purchaseMode ?? "ONE_TIME",
    enabled: offer?.enabled ?? false,
    allowedFrequencies: offer?.allowedFrequencies ?? [],
    discountType: offer?.discountType ?? "NONE",
    discountValue: offer?.discountValue ?? 0,
    minimumDurationDays: offer?.minimumDurationDays ?? 1,
    maximumSubscribers: offer?.maximumSubscribers ?? 100,
    allowPause: offer?.allowPause ?? true,
    allowSkip: offer?.allowSkip ?? true,
    schedulePolicy: offer?.schedulePolicy ?? null,
    paymentMode: "PER_DELIVERY"
  };
}

const draftSlot = code => ({code,label:"",start:"",end:"",cutoffDaysBefore:1,cutoffTime:""});
const categoriesFor = department => department==="Fresh" ? [["PRODUCE","Fruits & Vegetables"]] :
  department==="Kitchen" ? [["MEALS","Meals"],["PRODUCE","Fruits & Vegetables"]] :
  [["DAIRY","Milk & Dairy"],["PRODUCE","Fruits & Vegetables"]];

function DraftPolicy({department,value,onChange}) {
  const categories=categoriesFor(department);
  if(!value) return <div className="pi-variant-card"><h4>Delivery policy (draft)</h4>
    <p>Configure delivery counts, available slots and cut-off. Nothing is published automatically.</p>
    <button type="button" className="pi-secondary-btn" onClick={()=>onChange({
      category:categories[0][0],entitlements:[7,15,30],maxPauseDays:30,slots:[draftSlot("SLOT_1")]
    })}>Configure schedule</button></div>;
  const patch=fields=>onChange({...value,...fields});
  const slotPatch=(i,fields)=>patch({slots:value.slots.map((slot,j)=>j===i?{...slot,...fields}:slot)});
  return <section className="pi-variant-card daily-draft-policy">
    <h4>Delivery policy (draft)</h4>
    <p>Asia/Kolkata · Counts mean scheduled deliveries, not calendar days.</p>
    <div className="pi-form-grid">
      <label className="pi-field">DAILY+ category<select value={value.category} onChange={e=>patch({category:e.target.value})}>{categories.map(([id,label])=><option key={id} value={id}>{label}</option>)}</select></label>
      <label className="pi-field">Maximum pause (days)<input required type="number" min="1" max="90" value={value.maxPauseDays} onChange={e=>patch({maxPauseDays:Number(e.target.value)})}/></label>
    </div>
    <h4>Delivery counts</h4>
    <div className="pi-checkbox-grid">{[7,15,30].map(n=><label key={n}><input type="checkbox" checked={value.entitlements.includes(n)} onChange={e=>patch({entitlements:e.target.checked?[...value.entitlements,n].sort((a,b)=>a-b):value.entitlements.filter(x=>x!==n)})}/> {n} deliveries</label>)}</div>
    <h4>Delivery slots & cut-off</h4>
    {value.slots.map((slot,i)=><div className="pi-variant-card" key={i}>
      <div className="pi-form-grid">
        <label className="pi-field">Slot code<input required maxLength={24} pattern="[A-Z][A-Z0-9_]*" value={slot.code} onChange={e=>slotPatch(i,{code:e.target.value.toUpperCase()})}/></label>
        <label className="pi-field">Slot name<input required maxLength={60} value={slot.label} onChange={e=>slotPatch(i,{label:e.target.value})}/></label>
        <label className="pi-field">Delivery starts<input required type="time" value={slot.start} onChange={e=>slotPatch(i,{start:e.target.value})}/></label>
        <label className="pi-field">Delivery ends<input required type="time" value={slot.end} onChange={e=>slotPatch(i,{end:e.target.value})}/></label>
        <label className="pi-field">Cut-off day<select value={slot.cutoffDaysBefore} onChange={e=>slotPatch(i,{cutoffDaysBefore:Number(e.target.value)})}><option value={1}>Previous day</option><option value={0}>Same day</option></select></label>
        <label className="pi-field">Cut-off time<input required type="time" value={slot.cutoffTime} onChange={e=>slotPatch(i,{cutoffTime:e.target.value})}/></label>
      </div>
      <button type="button" className="pi-secondary-btn" disabled={value.slots.length===1} onClick={()=>patch({slots:value.slots.filter((_,j)=>j!==i)})}>Remove slot</button>
    </div>)}
    <button type="button" className="pi-secondary-btn" disabled={value.slots.length>=8} onClick={()=>{
      const codes=new Set(value.slots.map(slot=>slot.code));let n=1;while(codes.has("SLOT_"+n))n++;
      patch({slots:[...value.slots,draftSlot("SLOT_"+n)]});
    }}>Add slot</button>
    <button type="button" className="pi-secondary-btn" onClick={()=>onChange(null)}>Clear draft policy</button>
    <p>Draft only. Cut-offs are not enforced on live orders until activation is approved.</p>
  </section>;
}

function SchedulePreview({path,offer}) {
  const policy=offer.schedulePolicy;
  const [startDate,setStartDate]=useState(()=>new Date(Date.now()+(24*60+330)*60000).toISOString().slice(0,10));
  const [frequency,setFrequency]=useState(offer.allowedFrequencies[0]);
  const [days,setDays]=useState([1,2,3,4,5]);
  const [entitlement,setEntitlement]=useState(policy.entitlements[0]);
  const [slotCode,setSlotCode]=useState(policy.slots[0].code);
  const [skip,setSkip]=useState("");
  const [pauseStart,setPauseStart]=useState("");
  const [pauseEnd,setPauseEnd]=useState("");
  const [result,setResult]=useState(null);
  const [message,setMessage]=useState("");
  const [busy,setBusy]=useState(false);
  const controller=useRef(null);
  useEffect(()=>()=>controller.current?.abort(),[]);
  async function simulate(e) {
    e.preventDefault();
    if(busy)return;
    if(Boolean(pauseStart)!==Boolean(pauseEnd)){setMessage("Enter both pause dates.");return;}
    controller.current?.abort();
    const active=new AbortController();controller.current=active;
    setBusy(true);setMessage("");setResult(null);
    try{
      const data=await request(path+"/schedule-preview",{
        startDate,frequency,deliveryDays:frequency==="CUSTOM_DAYS"?days:[],
        entitlement,slotCode,skipDates:skip?[skip]:[],
        pauses:pauseStart&&pauseEnd?[{start:pauseStart,end:pauseEnd}]:[]
      },active.signal,"POST");
      if(!active.signal.aborted)setResult(data.preview);
    }catch(error){if(!active.signal.aborted)setMessage(error.message);}
    finally{if(!active.signal.aborted)setBusy(false);}
  }
  return <form className="pi-variant-card daily-schedule-preview" onSubmit={simulate} onChange={()=>{setResult(null);setMessage("");}}>
    <h4>Test a delivery schedule</h4>
    <p>Simulation only. No customer, payment, inventory reservation or order is created.</p>
    <fieldset disabled={busy}>
      <div className="pi-form-grid">
        <label className="pi-field">Start date<input type="date" value={startDate} required onChange={e=>setStartDate(e.target.value)}/></label>
        <label className="pi-field">Frequency<select value={frequency} onChange={e=>setFrequency(e.target.value)}>{FREQUENCIES.filter(([id])=>offer.allowedFrequencies.includes(id)).map(([id,label])=><option key={id} value={id}>{label}</option>)}</select></label>
        <label className="pi-field">Number of deliveries<select value={entitlement} onChange={e=>setEntitlement(Number(e.target.value))}>{policy.entitlements.map(n=><option key={n}>{n}</option>)}</select></label>
        <label className="pi-field">Delivery slot<select value={slotCode} onChange={e=>setSlotCode(e.target.value)}>{policy.slots.map(s=><option key={s.code} value={s.code}>{s.label} · {s.start}–{s.end}</option>)}</select></label>
        {offer.allowSkip&&<label className="pi-field">Simulate skip (optional)<input type="date" value={skip} onChange={e=>setSkip(e.target.value)}/></label>}
        {offer.allowPause&&<><label className="pi-field">Pause from<input type="date" value={pauseStart} onChange={e=>setPauseStart(e.target.value)}/></label><label className="pi-field">Pause through<input type="date" value={pauseEnd} onChange={e=>setPauseEnd(e.target.value)}/></label></>}
      </div>
      {frequency==="CUSTOM_DAYS"&&<div className="pi-checkbox-grid">{["Sun","Mon","Tue","Wed","Thu","Fri","Sat"].map((d,i)=><label key={d}><input type="checkbox" checked={days.includes(i)} onChange={e=>setDays(e.target.checked?[...days,i]:days.filter(x=>x!==i))}/> {d}</label>)}</div>}
      <button className="pi-primary-btn" type="submit">{busy?"Calculating…":"Preview schedule"}</button>
    </fieldset>
    {message&&<p role="alert">{message}</p>}
    {result&&<div role="status">
      <p>{result.scheduled} scheduled · {result.skipped} skipped · {result.paused} paused · Finish: {result.completionDate}</p>
      <details><summary>Delivery calendar & cut-offs</summary><ul>{result.rows.map(r=><li key={r.date}>{r.date} · {r.status} · Cut-off {new Date(r.cutoffAt).toLocaleString("en-IN",{timeZone:"Asia/Kolkata",dateStyle:"medium",timeStyle:"short"})} IST</li>)}</ul></details>
    </div>}
  </form>;
}

function OfferForm({ path }) {
  const [data, setData] = useState(null);
  const [form, setForm] = useState(null);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState("");
  const [locked, setLocked] = useState(false);
  const [reload, setReload] = useState(0);
  const active = useRef(null);
  const saving = useRef(false);

  const [subscriptionScope, setSubscriptionScope] = useState([path, reload]);

  if (!Object.is(subscriptionScope[0], path) || !Object.is(subscriptionScope[1], reload)) {
    setSubscriptionScope([path, reload]);
    setForm(null);
    setMessage("");
    setLocked(false);
  }

  useEffect(() => {
    const controller = new AbortController();
    active.current = controller;


    request(path, null, controller.signal)
      .then(result => {
        if (controller.signal.aborted) return;
        setData(result);
        setForm(configuration(result.offer));
      })
      .catch(error => {
        if (!controller.signal.aborted) {
          setMessage(error.message);
        }
      });

    return () => controller.abort();
  }, [path, reload]);

  function update(patch) {
    setForm(previous => ({ ...previous, ...patch }));
    setMessage("");
  }

  async function save(event) {
    event.preventDefault();

    if (saving.current || locked || !form) return;

    saving.current = true;
    setBusy(true);
    setMessage("");

    const controller = active.current;

    try {
      const result = await request(
        path, form, controller.signal
      );

      if (controller.signal.aborted) return;

      if (!result.offer || result.auditRecorded !== true) {
        throw new Error("Save could not be verified.");
      }

      setData(previous => ({...previous,offer:result.offer}));
      setForm(configuration(result.offer));
      setMessage("Subscription draft saved successfully.");
    } catch (error) {
      if (!controller.signal.aborted) {
        setMessage(error.message + " Reload before retrying.");
        setLocked(true);
      }
    } finally {
      saving.current = false;
      if (!controller.signal.aborted) setBusy(false);
    }
  }

  return (
    <section className="pi-variant-card">
      <h3>Subscription configuration</h3>

      {form && data && (
        <form onSubmit={save}>
          <p>
            {data.department} · Regular price ₹
            {(data.unitPaise / 100).toFixed(2)}
          </p>

          <fieldset disabled={busy || locked}>
            <div className="pi-form-grid">

              <label className="pi-field">
                Purchase mode
                <select
                  value={form.purchaseMode}
                  onChange={e => {
                    const mode = e.target.value;
                    update({
                      purchaseMode: mode,
                      enabled: mode !== "ONE_TIME",
                      allowedFrequencies:
                        mode === "ONE_TIME" ? [] : ["DAILY"],
                      discountType: "NONE",
                      discountValue: 0
                    });
                  }}
                >
                  <option value="ONE_TIME">One-time only</option>
                  <option value="BOTH">One-time & subscription</option>
                  <option value="SUBSCRIPTION_ONLY">
                    Subscription only — draft
                  </option>
                </select>
              </label>

              <label className="pi-field">
                Pricing policy
                <select
                  value={form.pricingMode}
                  onChange={e => update({
                    pricingMode: e.target.value
                  })}
                >
                  <option value="DYNAMIC">Dynamic price</option>
                  {data.department === "Kitchen" && (
                    <option value="FIXED">Fixed price</option>
                  )}
                </select>
              </label>

            </div>

            {form.enabled && (
              <>
                <h4>Delivery frequency</h4>

                <div className="pi-checkbox-grid">
                  {FREQUENCIES.map(([value, label]) => (
                    <label key={value}>
                      <input
                        type="checkbox"
                        checked={form.allowedFrequencies.includes(value)}
                        onChange={e => update({
                          allowedFrequencies: e.target.checked
                            ? [...form.allowedFrequencies, value]
                            : form.allowedFrequencies.filter(
                                item => item !== value
                              )
                        })}
                      />
                      {" "}{label}
                    </label>
                  ))}
                </div>

                <div className="pi-form-grid">

                  <label className="pi-field">
                    Discount type
                    <select
                      value={form.discountType}
                      onChange={e => update({
                        discountType: e.target.value,
                        discountValue: 0
                      })}
                    >
                      <option value="NONE">No discount</option>
                      <option value="FIXED">Fixed amount (₹)</option>
                      <option value="PERCENTAGE">Percentage (%)</option>
                    </select>
                  </label>

                  {form.discountType !== "NONE" && (
                    <label className="pi-field">
                      Discount value
                      <input
                        type="number"
                        min="0"
                        step="0.01"
                        required
                        max={form.discountType === "PERCENTAGE"
                          ? 99.99 : undefined}
                        value={form.discountValue / 100}
                        onChange={e => update({
                          discountValue: Math.round(
                            Number(e.target.value) * 100
                          )
                        })}
                      />
                    </label>
                  )}

                  {[
                    ["minimumDurationDays", "Minimum duration (days)", 365],
                    ["maximumSubscribers", "Maximum subscribers", 100000]
                  ].map(([key, label, max]) => (
                    <label className="pi-field" key={key}>
                      {label}
                      <input
                        type="number"
                        min="1"
                        max={max}
                        step="1"
                        required
                        value={form[key]}
                        onChange={e => update({
                          [key]: Number(e.target.value)
                        })}
                      />
                    </label>
                  ))}

                </div>

                <div className="pi-checkbox-grid">
                  {[
                    ["allowPause", "Allow pause and resume"],
                    ["allowSkip", "Allow skip delivery"]
                  ].map(([key, label]) => (
                    <label key={key}>
                      <input
                        type="checkbox"
                        checked={form[key]}
                        onChange={e => update({
                          [key]: e.target.checked
                        })}
                      />
                      {" "}{label}
                    </label>
                  ))}
                </div>

                <DraftPolicy department={data.department} value={form.schedulePolicy}
                  onChange={schedulePolicy=>update({schedulePolicy})}/>
                <p>Payment: COD per delivery (draft). Advance payment requires verified activation.</p>
              </>
            )}

            <button type="submit" className="pi-primary-btn">
              {busy ? "Saving..." : "Save subscription draft"}
            </button>

          </fieldset>
        </form>
      )}
      {data?.offer?.enabled && data.offer.schedulePolicy && form &&
        JSON.stringify(form) === JSON.stringify(configuration(data.offer)) &&
        <SchedulePreview key={path+":"+data.offer.__v} path={path} offer={data.offer}/>}


      <p role="status">{message}</p>

      <button
        type="button"
        className="pi-secondary-btn"
        disabled={busy}
        onClick={() => setReload(value => value + 1)}
      >
        Reload configuration
      </button>

      <p>Draft only. Recurring orders are not active.</p>
    </section>
  );
}

export default function SubscriptionEditor({ branchId }) {
  const [listings, setListings] = useState([]);
  const [page, setPage] = useState(1);
  const [hasMore, setHasMore] = useState(false);
  const [selected, setSelected] = useState("");
  const [pack, setPack] = useState("");
  const [message, setMessage] = useState("");
  const [loading, setLoading] = useState(true);

  const [listingScope, setListingScope] = useState([branchId, page]);

  if (!Object.is(listingScope[0], branchId) || !Object.is(listingScope[1], page)) {
    setListingScope([branchId, page]);
    setLoading(true);
    setSelected("");
    setPack("");
    setListings([]);
    setMessage("");
  }

  useEffect(() => {
    const controller = new AbortController();


    request(
      "/stores/" + branchId + "/listings?page=" + page,
      null,
      controller.signal
    )
      .then(result => {
        if (controller.signal.aborted) return;
        setListings(result.listings);
        setHasMore(result.hasMore);
      })
      .catch(error => {
        if (!controller.signal.aborted) {
          setMessage(error.message);
        }
      })
      .finally(() => {
        if (!controller.signal.aborted) setLoading(false);
      });

    return () => controller.abort();
  }, [branchId, page]);

  const listing = listings.find(item => item._id === selected);

  const path = listing && pack
    ? "/stores/" + branchId +
      "/prices/" + listing._id +
      "/packs/" + pack
    : null;

  return (
    <section className="pi-variant-section subscription-editor">
      <h3>Subscription Management</h3>
      <p>Configure recurring deliveries for this store.</p>

      <label className="pi-field">
        Select product
        <select
          disabled={loading}
          value={selected}
          onChange={e => {
            const item = listings.find(
              row => row._id === e.target.value
            );

            setSelected(e.target.value);
            setPack(item && !item.packs?.length
              ? "standard" : "");
          }}
        >
          <option value="">Choose product</option>
          {listings.map(item => (
            <option key={item._id} value={item._id}>
              {item.name} · {item.department} · {item.unit}
              {item.variantId
                ? " · Variant " + item.variantId.slice(-6)
                : ""}
            </option>
          ))}
        </select>
      </label>

      <button
        type="button"
        disabled={loading || page === 1}
        onClick={() => setPage(value => value - 1)}
      >
        Previous
      </button>

      {" Page " + page + " "}

      <button
        type="button"
        disabled={loading || !hasMore}
        onClick={() => setPage(value => value + 1)}
      >
        Next
      </button>

      {loading && <p>Loading products...</p>}
      {!loading && !listings.length && (
        <p>No eligible listings on this page.</p>
      )}

      {listing?.packs?.length > 0 && (
        <label className="pi-field">
          Select pack
          <select value={pack}
            onChange={e => setPack(e.target.value)}>
            <option value="">Choose pack</option>
            {listing.packs.map(item => (
              <option key={item._id} value={item._id}>
                {item.style} · {item.grams} g · ₹
                {(item.unitPaise / 100).toFixed(2)}
              </option>
            ))}
          </select>
        </label>
      )}

      {path && <OfferForm key={path} path={path}/>}

      {message && <p role="alert">{message}</p>}
    </section>
  );
}
