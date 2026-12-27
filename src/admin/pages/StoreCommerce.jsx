import SubscriptionEditor from "../features/subscriptions/components/SubscriptionEditor";
import { useEffect, useState } from "react";
import {notifyCatalogChange} from "../../utils/storeCatalog";
import API from "../../services/api";
import { getToken } from "../../utils/auth";
import "../../styles/admin/StoreCommerce.css";

async function request(path, body, signal){
  const res=await fetch(API+"/api/"+path,{method:body?"PUT":"GET",signal,
    headers:{"Content-Type":"application/json",Authorization:"Bearer "+getToken()},
    body:body?JSON.stringify(body):undefined});
  const data=await res.json();
  if(!res.ok) throw new Error(data.message||"Unable to load store.");
  return data;
}
const fees={firstAbove:"First order above (INR)",firstBps:"First order discount (%)",delivery:"Base delivery ₹",perKm:"Per kilometre ₹",freeAbove:"Free delivery from ₹",packing:"Packing ₹",
  handling:"Handling ₹",platform:"Platform fee ₹",gstBps:"GST on fees %",coupon:"Coupon code",discount:"Coupon discount ₹"};
const prices={purchasePaise:"Cost ₹",mrpPaise:"MRP ₹",sellingPaise:"Selling price ₹",quantity:"Packs available"};

const blankPack=()=>({bulkMin:0,bulkOffPaise:0,style:"Whole",grams:500,yieldPercent:100,basePaise:"",packagingPaise:0,labourPaise:0,feePaise:0,minutes:0});

function PackEditor({values,saving,onSave,cancel,templates}){
  const [packs,setPacks]=useState(()=>values.packs?.length?values.packs:templates?.length?templates.map(t=>({...blankPack(),style:t.style,grams:t.grams})):[blankPack()]);
  const [cost,setCost]=useState(values.purchasePaise/100);
  function submit(event){
    event.preventDefault();
    const form=new FormData(event.currentTarget);
    const sellingPaise=packs[0].basePaise+packs[0].feePaise;
    onSave({packs,sellingPaise,mrpPaise:sellingPaise,purchasePaise:Math.round(cost*100),
      quantity:Number(form.get("quantity")),enabled:form.has("enabled"),revision:values.revision});
  }
  return <form onSubmit={submit}>
    <h3>Whole &amp; fresh cut</h3>
    <p>All sizes draw from one raw stock. Enter net weights after trimming. Saving switches this listing to grams permanently.</p>
    <fieldset disabled={saving} className="pack-config">
      <div className="store-fields">
        <label>Raw stock (g)<input name="quantity" type="number" required min="0" max="1000000000" defaultValue={values.quantity}/></label>
        <label>Cost per kg (INR)<input type="number" required min="0" step="0.01" value={cost} onChange={e=>setCost(e.target.value)}/></label>
      </div>
      {packs.map((p,i)=>{
        const update=patch=>setPacks(packs.map((v,j)=>i===j?{...v,...patch}:v));
        const whole=p.style==="Whole";
        const raw=Math.ceil(p.grams*100/p.yieldPercent);
        const total=(Number(p.basePaise)+Number(p.feePaise))/100;
        const packCost=(raw*cost/1000)+(Number(p.packagingPaise)+Number(p.labourPaise))/100;
        return <fieldset className="pack-row" key={i}>
          <legend>Pack {i+1}</legend>
          <div className="store-fields">
            <label>Preparation<select value={p.style} onChange={e=>update({style:e.target.value,
              ...(e.target.value==="Whole"?{feePaise:0,minutes:0,yieldPercent:100}:{})})}>
              {["Whole","Peeled","Diced","Sliced","Chopped","Grated"].map(v=><option key={v}>{v}</option>)}
            </select></label>
            {[["grams","Net weight (g)",1,25000],["basePaise","Pack price (INR)",0.01,1000000],
              ["bulkMin","Bulk from (packs, 0 = off)",0,99],["bulkOffPaise","Discount per pack (₹)",0,1000000],
              ["packagingPaise","Packaging (INR)",0,1000000],["labourPaise","Labour (INR)",0,1000000],
              ...whole?[]:[["yieldPercent","Usable yield (%)",1,100],["feePaise",p.style==="Peeled"?"Peeling fee (₹)":"Cutting fee (₹)",0,1000000],["minutes","Prep minutes",0,240]]]
              .map(([key,label,min,max])=>{
                const scale=key.endsWith("Paise")?100:1;
                return <label key={key}>{label}<input type="number" min={min} max={max} required step={1/scale}
                  value={p[key]===""?"":(p[key]??0)/scale}
                  onChange={e=>update({[key]:e.target.value===""?"":Math.round(Number(e.target.value)*scale)})}/></label>;
              })}
          </div>
          {p.grams>0 && p.yieldPercent>0 && p.basePaise>0 && <p>
            Customer pays INR {total.toFixed(2)} · Raw {raw} g · Estimated trim {raw-p.grams} g · Direct cost INR {packCost.toFixed(2)}
            <br/>Contribution INR {(total-packCost).toFixed(2)} ({((total-packCost)*100/total).toFixed(1)}%) before delivery, taxes and overhead.
          </p>}
          {packs.length>1 && <button type="button" className="st-link" onClick={()=>setPacks(packs.filter((_,j)=>i!==j))}>Remove pack</button>}
        </fieldset>;
      })}
      {packs.length<12 && <button type="button" className="st-link" onClick={()=>setPacks([...packs,blankPack()])}>+ Add weight or cut</button>}
      <label><input type="checkbox" name="enabled" defaultChecked={values.enabled}/> Available for sale</label>
      <button className="st-btn">Save packs and raw stock</button>
      {!values.packs?.length && <button type="button" className="st-link" onClick={cancel}>Cancel</button>}
    </fieldset>
  </form>;
}

function Editor({path,labels,title,templates}){
  const [configure,setConfigure]=useState(false);
  const [data,setData]=useState();
  const [message,setMessage]=useState("");
  const [saving,setSaving]=useState(false);
  useEffect(()=>{
    const controller=new AbortController();
    request(path,null,controller.signal).then(setData).catch(e=>{if(!controller.signal.aborted)setMessage(e.message)});
    return ()=>controller.abort();
  },[path]);
  const values=data?.rules||data;
  async function save(e){
    e.preventDefault();
    const fields=new FormData(e.target);
    const body={revision:values.revision};
    for(const key of Object.keys(labels)){
      const v=fields.get(key);
      body[key]=key==="coupon"?v:key==="quantity"?Number(v):Math.round(Number(v)*100);
    }
    if(labels===prices) body.enabled=fields.has("enabled");
    persist(body);
  }
  async function persist(body){
    setMessage("");
    setSaving(true);
    try{
      const result=await request(path,body);
      setData(result);
      if(labels===prices)notifyCatalogChange();
      setMessage("Saved successfully.");
      if(result.rules) setData(await request(path));
    }catch(err){setMessage(err.message)}
    finally{setSaving(false)}
  }
  if(labels===prices && values && (configure || values.packs?.length))return <>
    <PackEditor templates={templates} values={values} saving={saving} onSave={persist} cancel={()=>setConfigure(false)}/>
    <p role="status">{message}</p>
  </>;
  return <form onSubmit={save}>
    <h3>{title}</h3>
    {labels===prices && values?.quantity===0 && <button type="button" disabled={saving} className="st-link"
      onClick={()=>setConfigure(true)}>Set up whole &amp; fresh-cut packs</button>}
    {values && <><div className="store-fields">{Object.entries(labels).map(([key,label])=>
      <label key={key}>{label}
        <input disabled={saving} name={key} type={key==="coupon"?"text":"number"} min="0" max={key.endsWith("Bps")?100:undefined} step={key==="quantity"?1:0.01}
          required={key!=="coupon"} maxLength={24} defaultValue={["coupon","quantity"].includes(key)?values[key]:(values[key]??0)/100}
          onChange={()=>setMessage("")}/>
      </label>)}</div>
      {labels===prices && <label><input type="checkbox" name="enabled" defaultChecked={values.enabled!==false} disabled={saving}/> Available for sale at this store</label>}
      <button className="st-btn" disabled={saving}>{saving?"Saving…":"Save "+title.toLowerCase()}</button></>}
    <p role="status">{message}</p>
    {data?.changes?.length>0 && <details><summary>Recent changes</summary>
      {data.changes.map(c=><p key={c._id}>{new Date(c.createdAt).toLocaleString("en-IN")} · {c.productId?
        "PRD-"+c.productId.toUpperCase()+" · ₹"+(c.before.sellingPaise/100)+" → ₹"+(c.after.sellingPaise/100)+" · "+c.after.quantity+" packs":"Service charges updated"}</p>)}
    </details>}
  </form>;
}

export function SharedStock({branchId}){
  const [products,setProducts]=useState([]);
  const [product,choose]=useState("");
  const [error,setError]=useState("");
  const path="commerce/"+branchId+"/rates";
  useEffect(()=>{
    const controller=new AbortController();
    request(path,null,controller.signal).then(data=>setProducts(data.products))
      .catch(e=>{if(!controller.signal.aborted)setError(e.message)});
    return ()=>controller.abort();
  },[path]);
  return <details className="st-panel store-commerce">
    <summary>Set price and stock for an existing shared product</summary>
    {error && <p role="alert">{error}</p>}
    <label>Shared product<select value={product} onChange={e=>choose(e.target.value)}>
      <option value="">Choose a product</option>
      {products.map(p=><option key={p._id} value={p._id}>{p.name} - {p.unit}</option>)}
    </select></label>
    {product && <Editor key={product} templates={products.find(p=>p._id===product)?.packTemplates} path={path+"/"+product} labels={prices} title="Price and stock"/>}
  </details>;
}

export function MasterRates({subscriptionsOnly=false}={}){
  const [stores,setStores]=useState([]);
  const [id,select]=useState("");
  const [error,setError]=useState("");
  useEffect(()=>{
    const controller=new AbortController();
    request("commerce/stores",null,controller.signal)
      .then(data=>setStores(data.stores.filter(s=>s.id!=="default")))
      .catch(e=>{if(!controller.signal.aborted)setError(e.message)});
    return ()=>controller.abort();
  },[]);
  return <section className="st-panel store-commerce">
    <label>{subscriptionsOnly ? "Choose a store to manage daily plans" : "Store pricing and availability"}
      <select value={id} onChange={e=>select(e.target.value)}>
        <option value="">Select a store</option>
        {stores.map(s=><option key={s.id} value={s.id}>{s.name}</option>)}
      </select>
    </label>
    {error && <p role="alert">{error}</p>}
    {id && !subscriptionsOnly && <SharedStock key={id} branchId={id}/>}
    {id && subscriptionsOnly && <SubscriptionEditor key={id} branchId={id}/>}
    {id && !subscriptionsOnly && (
      <details className="st-panel subscription-management">
        <summary>Subscription Management</summary>
        <SubscriptionEditor
          key={"subscription-"+id}
          branchId={id}
        />
      </details>
    )}
  </section>;
}

export default function StoreCommerce(){
  const [stores,setStores]=useState([]);
  const [selected,select]=useState("");
  const [error,setError]=useState("");
  useEffect(()=>{
    const controller=new AbortController();
    request("commerce/stores",null,controller.signal)
      .then(list=>{
        setStores(list.stores);
        select(list.stores.find(s=>s.scope===list.active)?.id||"default");

      }).catch(e=>{if(!controller.signal.aborted)setError(e.message)});
    return ()=>controller.abort();
  },[]);
  return <section className="st-panel store-commerce">
    <h2>Offers, coupons &amp; service charges</h2>
    {error && <p role="alert">{error}</p>}
    {selected && <>
      <label>Manage store<select value={selected} onChange={e=>{select(e.target.value)}}>
        {stores.map(s=><option value={s.id} key={s.id}>{s.name}</option>)}
      </select></label>
      <small>{stores.find(s=>s.id===selected)?.scope} · This selection only changes the settings you edit.</small>
      <p>First-order savings apply above the selected subtotal on single-store orders. The larger of the coupon and welcome discount applies. Free delivery uses the subtotal before coupons. Use 0 to turn a fee or free delivery threshold off. Product prices include tax. GST here applies to service fees only.</p>
      <Editor key={selected} path={"commerce/"+selected+"/settings"} labels={fees} title="Service charges"/>
    </>}
  </section>;
}
