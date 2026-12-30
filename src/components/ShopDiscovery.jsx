import {useEffect,useState} from "react";
import {Link,useLocation} from "react-router-dom";
import defaults from "../../backend/config/landingSettings.json";
import {getPublishedWebsiteContent,recentShopContent} from "../services/websiteContentApi";
import {getToken,getUser} from "../utils/auth";
import API from "../services/api";
import {department,loadEntry} from "../utils/entry.mjs";
import {picks,shortcuts,storesFor} from "../utils/shopDiscovery.mjs";

import "../styles/customer/ShopDiscovery.css";

const labels={DAIRY:"Milk & Dairy",PRODUCE:"Fruits & Vegetables",MEALS:"Daily Meals"};
function Daily({row,photo,Photo}){
  const {hash}=useLocation();
  const [open,toggle]=useState(hash==="#daily-plans");
  const [category,select]=useState("");
  const [session,change]=useState(0);
  const [result,set]=useState(null);
  useEffect(()=>{
    const reset=()=>{set(null);select("");change(n=>n+1)};
    window.addEventListener("organigoAuthChanged",reset);
    return ()=>window.removeEventListener("organigoAuthChanged",reset);
  },[]);
  useEffect(()=>{if(hash==="#daily-plans")toggle(true)},[hash]);
  useEffect(()=>{
    if(!open||result)return;
    let token;
    try{token=getToken()}catch{set({drafts:[]});return}
    if(!token||getUser()?.role!=="customer"){set({drafts:[]});return}
    const controller=new AbortController();
    const timer=setTimeout(async()=>{
      try{
        const res=await fetch(API+"/api/subscriptions/mine",{cache:"no-store",
          headers:{Authorization:"Bearer "+token},signal:AbortSignal.any([controller.signal,AbortSignal.timeout(10000)])});
        if(!res.ok)throw Error();
        const data=await res.json();
        if(!Array.isArray(data.drafts))throw Error();
        if(!controller.signal.aborted&&getToken()===token)set(data);
      }catch{if(!controller.signal.aborted)set({error:true})}
    },0);
    return ()=>{clearTimeout(timer);controller.abort()};
  },[open,result,session]);
  const drafts=result?.drafts||[];
  return <section id="daily-plans" className="sd-pass">
    <button className="sd-toggle" aria-expanded={open} aria-controls="sd-plans" onClick={()=>toggle(!open)}>
      <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" aria-hidden="true"><rect x="3" y="5" width="18" height="16" rx="3"/><path d="M7 2v6m10-6v6M3 11h18m-13 5 3 2 5-5"/></svg>
      <b>DAILY+</b><span>{row.title}</span>{photo&&<Photo src={photo} alt=""/>}
      <svg width="18" height="18" viewBox="0 0 20 20" aria-hidden="true"><path d="m4 7 6 6 6-6" fill="none" stroke="currentColor" strokeWidth="2"/></svg>
    </button>
    <div id="sd-plans" className="sd-slide" inert={!open}><div>
      {row.description&&<p>{row.description}</p>}
      {!result?<p role="status">Checking plans…</p>:result.error?<p>Could not load saved plans. <button onClick={()=>set(null)}>Retry</button></p>:
        <><p>New subscriptions aren’t open yet.</p>
        {drafts.length>0&&<><strong>Saved drafts · not active</strong><div className="sd-tabs">
          {Object.entries(labels).filter(([id])=>drafts.some(d=>d.category===id)).map(([id,name])=>
            <button key={id} aria-pressed={category===id} onClick={()=>select(id)}>{name}</button>)}
        </div>{drafts.filter(d=>d.category===category).map(d=>
          <p key={d._id}>{d.productName} × {d.quantity} · {d.frequency} · {d.slot?.label} · ₹{d.quote.quotedUnitPaise/100} estimated per unit</p>)}</>}
        </>}
    </div></div>
  </section>;
}

function Partners({stores,limit,Photo}){
  const [filter,set]=useState("All Partners");
  const tabs=["All Partners",...new Set(stores.map(s=>s.group))];
  const active=tabs.includes(filter)?filter:tabs[0];
  return <>
    {tabs.length>2&&<div className="sd-tabs">{tabs.map(t=><button key={t} aria-pressed={active===t} onClick={()=>set(t)}>{t}</button>)}</div>}
    <div className="sd-stores">{stores.filter(s=>active===tabs[0]||s.group===active).slice(0,limit).map(s=>
      <Link key={s.storeId} to={department("/",s.shelf).to+"?seller="+encodeURIComponent(s.storeId)}>
        {s.photo&&<Photo src={s.photo} alt="" preset="thumbnail"/>}
        <span><small>{s.businessType?.replaceAll("_"," ")||s.group}</small><strong>{s.name}</strong>
        <b>{s.shelf==="Kitchen"?"View menu":"Shop now"} →</b></span>
      </Link>)}</div>
  </>;
}

export default function ShopDiscovery({directory,products,Photo,loading,error,retry,mobile,renderProduct,Shelf,brand}){
  const [page,setPage]=useState(recentShopContent);
  useEffect(()=>{
    if(page)return;
    let active=true;
    loadEntry(getPublishedWebsiteContent).then(({content})=>{if(active)setPage(content)});
    return ()=>{active=false};
  },[page]);
  const settings=page?.landingSettings||defaults;
  const stores=storesFor(directory,products);
  const restaurants=stores.filter(s=>s.shelf==="Kitchen");
  const rows=settings.discovery||defaults.discovery;
  return <div className="sd" data-theme={settings.theme} data-motion={settings.animationEnabled}>
    {error&&<p role="alert">{error} <button onClick={()=>retry()}>Retry</button></p>}

    {directory?.error&&!error&&<p role="status">Nearby sellers unavailable. <button onClick={()=>retry()}>Retry</button></p>}
    {rows.filter(row=>row.enabled).map(row=>{
      const photo=page?.sections?.find(s=>s.enabled!==false&&s.slot===row.photo)?.image;
      if(row.id==="daily")return <Daily key={row.id} {...{row,photo,Photo}}/>;
      if(error)return null;
      const partners=row.id==="partners", food=row.id==="Kitchen";
      if(loading||partners&&!directory)return <div key={row.id} className="sd-loading" aria-label="Loading" aria-busy="true"/>;
      const limit=mobile?row.mobile:row.desktop;
      const items=picks(products,row);
      const own=items.find(p=>!p.isPartner);
      if(partners ? !stores.length : !items.length&&!(food&&restaurants.length))return null;
      const dept=department("/",row.id);
      return <section key={row.id} className="sd-block" id={"um-"+row.id} data-group={row.id}>
        <header>{photo&&<Photo src={photo} alt="" preset="thumbnail"/>}<div>
          {dept&&<small>{dept.label}</small>}<h2>{row.title}</h2>{row.description&&<p>{row.description}</p>}
        </div>{dept&&<Link to={dept.to}>View all →</Link>}</header>
        {partners?<Partners {...{stores,limit,Photo}}/>:food?<div className="sd-kitchens">
          {own&&<Link to="/kitchen?view=own"><Photo src={own.image} alt=""/><strong>{brand} Canteen</strong><span>View menu →</span></Link>}
          {restaurants.length>0&&<Link to="/kitchen?view=restaurants">{restaurants[0].photo&&<Photo src={restaurants[0].photo} alt=""/>}<strong>Local Restaurants</strong><span>Explore →</span></Link>}
        </div>:<div className="sd-shortcuts">{shortcuts(items,row).map(c=>
          <Link key={c.name} to={dept.to+"?"+c.query}><Photo src={c.image} alt="" preset="thumbnail"/>{c.name}</Link>)}</div>}
        {items.length>0&&<Shelf name={food?"Popular Dishes":row.id==="Fresh"?"Today’s Fresh Picks":"Everyday Essentials"}>
          {items.slice(0,limit).map(p=>renderProduct(p,food?"dish":"retail"))}
        </Shelf>}
      </section>;
    })}
  </div>;
}
