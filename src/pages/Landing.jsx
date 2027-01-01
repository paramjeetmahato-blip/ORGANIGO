import TestingMediaImage from "../components/TestingMediaImage";
import {Children,useEffect,useRef,useState} from "react";
import {Link,useLocation} from "react-router-dom";
import {useBrand} from "../branding/brand";
import {getToken,getUser} from "../utils/auth";
import Footer from "../components/Footer";
import ShopIcon from "../components/ShopIcon";
import useWebsiteContent from "../hooks/useWebsiteContent";
import {LandingPhoto,LandingVideo,mediaUrl} from "../components/landing/LandingMedia";
import defaults from "../../backend/config/landingDefaults.json";
import {modes,rememberShopping} from "../utils/entry.mjs";
import {mealServices} from "../utils/marketplaceHome.mjs";
import {readLocation} from "../utils/customerLocation";
import {coverage} from "../utils/deliveryZones";
import "../styles/customer/Landing.css";

import defaultSettings from "../../backend/config/landingSettings.json";
const fallbackSlots=new Map(defaults.sections.map(section=>[section.slot,section]));
const steps=[["explore","source"],["legal","inspect"],["check","wash"],["support","prepare"],["bag","seal"],["location","doorstep"]];
const values=[["explore","value-fresh"],["legal","value-hygiene"],["store","value-local"],["location","value-delivery"]];
// Use the same outline SVG renderer as the shopping website, with landing-specific paths.
const photos={
  fruit:"/categories/harvest-cups.jpg",vegetable:"/services/fresh-cut.jpg",
  kitchen:"/categories/window-kitchen.webp",packing:"/categories/harvest-box.jpg",
  restaurant:"/categories/card-feast.jpg",retail:"/services/grocery.jpg",
  supplier:"/categories/produce-preview.jpg",career:"/categories/harvest-combo.jpg"
};
const paths={
  explore:"M4 20 16 8M6 18C-1 6 14 5 21 3 20 14 18 21 6 18Z",
  check:"M12 2Q5 11 5 15a7 7 0 0 0 14 0Q19 11 12 2ZM9 15l2 2 4-5",
  support:"M3 11a4 4 0 0 1 3-7 6 6 0 0 1 12 0 4 4 0 0 1 3 7l-3 2v8H6v-8zM6 17h12",
  legal:"M12 2l8 4v6c0 4.5-3.5 8-8 10-4.5-2-8-5.5-8-10V6zM8 12l3 3 5-6",
  bag:"M4 8h16l1 13H3L4 8zm4 1V6a4 4 0 0 1 8 0v3",
  location:"M2 17V5h12v12H8m6-9h4l4 5v4h-2m-6 0h2M4 17a2 2 0 1 0 4 0 2 2 0 1 0-4 0m12 0a2 2 0 1 0 4 0 2 2 0 1 0-4 0",
  store:"M3 10l3-7h12l3 7M4 10v11h16V10M3 10h18M9 21v-7h6v7",
  career:"M3 7h18v14H3zM8 7V3h8v4M3 12h18M10 12v3h4v-3",
  help:"M3 14v-3a9 9 0 0 1 18 0v3M3 14h3v5H3zM18 14h3v5h-3zM18 19l-3 3h-3",
  pin:"M20 10c0 5-8 12-8 12S4 15 4 10a8 8 0 1 1 16 0ZM12 7a3 3 0 1 0 0 6 3 3 0 0 0 0-6Z",
  account:"M16 8a4 4 0 1 1-8 0 4 4 0 0 1 8 0ZM4 21v-2a8 8 0 0 1 16 0v2M4 21h16",
  menu:"M3 6h18M3 12h18M3 18h18",
  close:"M6 6l12 12M18 6 6 18",
  arrow:"M4 12h16m-6-6 6 6-6 6",

};
function Mark({name}){if(name==="bag")return <ShopIcon name="bag"/>;return <svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d={paths[name]||paths.check}/></svg>;}
function Arrow(){return <Mark name="arrow"/>;}

function deliveryText(){
  try{
    const hub=JSON.parse(localStorage.getItem("organigoDeliverySettings"));
    const point=readLocation();
    if(hub?.active===false)return "Delivery is paused. You can still browse.";
    if(point?.approximate)return "Choose an exact delivery address to check availability.";
    if(hub&&Number.isFinite(point?.latitude)&&Number.isFinite(point?.longitude)){
      return coverage(hub,point.latitude,point.longitude).available
        ?"Your selected address is within a delivery area."
        :"Delivery isn't available at your selected address yet. You can still browse.";
    }
  }catch{/* Unconfirmed is not the same as unavailable. */}
  return "Choose your delivery address in the shop to check availability.";
}

function LandingLink({to,children,...props}){
  const location=useLocation();
  if(to.startsWith("#"))return <a href={to} {...props}>{children}</a>;
  if(to==="/shop"){
    // Replace the smart root so Back cannot immediately bounce back to shopping.
    const root=location.pathname==="/";
    return <Link to={{pathname:to,search:location.search}} replace={root} onClick={rememberShopping} {...props}>{children}</Link>;
  }
  return <Link to={to} {...props}>{children}</Link>;
}

function LandingHeader({brand,settings}){
  const [open,setOpen]=useState(false);
  const [account,setAccount]=useState(()=>Boolean(getToken()&&getUser()?.role==="customer"));
  const toggleRef=useRef(null);
  useEffect(()=>{
    const read=()=>setAccount(Boolean(getToken()&&getUser()?.role==="customer"));
    window.addEventListener("organigoAuthChanged",read);
    return ()=>window.removeEventListener("organigoAuthChanged",read);
  },[]);
  return <header className="lp-header">
    <div className="lp-header-inner" onKeyDown={event=>{if(event.key==="Escape"&&open){setOpen(false);toggleRef.current?.focus();}}}>
      <Link className="lp-logo" to="/welcome" aria-label={brand.name+" home"}><TestingMediaImage src={brand.logo} width={150} height={50} alt={brand.name}/></Link>
      <button ref={toggleRef} className="lp-nav-toggle" type="button" aria-expanded={open} aria-controls="lp-nav" onClick={()=>setOpen(v=>!v)} aria-label={open?"Close navigation":"Open navigation"}><Mark name={open?"close":"menu"}/></button>
      <nav id="lp-nav" className="lp-nav" aria-label="Main navigation" data-open={open}>
        {settings.navigation.filter(item=>item.enabled).map((item,i)=><LandingLink key={i} to={item.target} onClick={()=>setOpen(false)}>{item.label}</LandingLink>)}
      </nav>
      <Link className="lp-login" to={account?"/account":"/login"} aria-label={account?"Account":"Login"}><Mark name="account"/><span>{account?"Account":"Login"}</span></Link>
      <LandingLink className="lp-button lp-header-shop" to="/shop">Start shopping <Arrow/></LandingLink>
    </div>
  </header>;
}

function RotatingHeadline({heading,settings,loading}){
  const words=settings.words;
  const [index,setIndex]=useState(0);
  const [reduced,setReduced]=useState(()=>typeof window==="undefined"||window.matchMedia("(prefers-reduced-motion: reduce)").matches||Boolean(navigator.connection?.saveData));
  useEffect(()=>{
    const query=window.matchMedia("(prefers-reduced-motion: reduce)");
    const refresh=()=>setReduced(query.matches||Boolean(navigator.connection?.saveData));
    query.addEventListener("change",refresh);
    return ()=>query.removeEventListener("change",refresh);
  },[]);
  useEffect(()=>{
    if(loading||reduced||!settings.animationEnabled||index>=words.length-1||document.hidden)return;
    const timer=setTimeout(()=>setIndex(previous=>Math.min(previous+1,words.length-1)),settings.animationSpeed);
    const stop=()=>{if(document.hidden){clearTimeout(timer);setIndex(words.length-1);}};
    document.addEventListener("visibilitychange",stop);
    return ()=>{clearTimeout(timer);document.removeEventListener("visibilitychange",stop);};
  },[loading,reduced,settings.animationEnabled,settings.animationSpeed,index,words.length]);
  const animate=!loading&&!reduced&&settings.animationEnabled;
  return <div className="lp-headline">
    <h1>{heading}<span className="lp-sr-only"> {words.join(" ")}</span>
      <span className="lp-rotate" aria-hidden="true" data-animation={animate?settings.animationStyle:"none"}>
        {words.map((word,i)=><span key={i} className="lp-word-reserve">{word}</span>)}
        <span className="lp-word-current" key={index}>{words[reduced||!settings.animationEnabled?0:index]||words[0]}</span>
      </span>
    </h1>
  </div>;
}

function LandingSections({settings,children}){
  const sections=Children.toArray(children);
  return settings.groups.filter(g=>g.enabled).map(g=>sections.find(node=>node?.props?.["data-group"]===g.id)||null);
}

function CardVisual({section,photo,icon,alt=""}){
  return <div className="lp-card-image"><LandingPhoto section={section} fallback={photo} alt={alt}><div className="lp-card-icon"><Mark name={icon}/></div></LandingPhoto>{section.caption&&<span className="lp-card-caption">{section.caption}</span>}</div>;
}

export default function Landing(){
  const state=useWebsiteContent("landing");
  return <LandingView {...state}/>;
}

export function LandingView({content,loading=false,error=null,retry=()=>{},preview=false}){
  const brand=useBrand();
  const rawSettings={...defaultSettings,...content?.landingSettings};
  const target=to=>to==="#departments"&&!rawSettings.groups.find(g=>g.id==="departments")?.enabled?"/shop":to;
  const settings={...rawSettings,primaryTarget:target(rawSettings.primaryTarget),secondaryTarget:target(rawSettings.secondaryTarget),navigation:rawSettings.navigation.map(n=>({...n,target:target(n.target)}))};
  const groupTitle=(id,fallback)=>settings.groups.find(g=>g.id===id)?.title||fallback;
  const [area,setArea]=useState(deliveryText);
  const mainRef=useRef(null);
  useEffect(()=>{
    if(preview)return;
    const id=window.location.hash.slice(1);
    if(["departments","hygiene","journey","opportunities"].includes(id)){
      const frame=requestAnimationFrame(()=>document.getElementById(id)?.scrollIntoView({block:"start"}));
      return ()=>cancelAnimationFrame(frame);
    }
  },[content,preview]);
  useEffect(()=>{
    const refresh=()=>setArea(deliveryText());
    const events=["organigoLocationUpdated","organigoSelectedAddressUpdated","organigoDeliverySettingsUpdated"];
    events.forEach(event=>window.addEventListener(event,refresh));
    return ()=>events.forEach(event=>window.removeEventListener(event,refresh));
  },[]);
  useEffect(()=>{
    if(preview||navigator.connection?.saveData||!("IntersectionObserver" in window)||window.matchMedia("(prefers-reduced-motion: reduce)").matches)return;
    const observer=new IntersectionObserver(entries=>entries.forEach(entry=>{
      if(entry.isIntersecting){entry.target.classList.add("lp-revealed");observer.unobserve(entry.target);}
    }),{threshold:.08});
    mainRef.current?.querySelectorAll("[data-reveal]").forEach(node=>observer.observe(node));
    return ()=>observer.disconnect();
  },[content,preview]);
  const published=new Map((content?.sections||[]).filter(section=>section.enabled!==false).map(section=>[section.slot,section]));
  // Published slots may be disabled. Essential navigation stays available; optional cards respect visibility.
  const slot=(id,essential=false)=>published.get(id)||(!content?.publishedAt||essential?fallbackSlots.get(id):null);
  const hero=slot("hero",true), hygiene=slot("hygiene"), journey=slot("journey"), daily=slot("daily"), commitment=slot("commitment");
  const cityText=Array.isArray(content?.serviceCities)&&content.serviceCities.length?content.serviceCities.join(" · "):"";
  const coverageText=loading&&!content?"Checking service cities…":cityText||(!error&&Array.isArray(content?.serviceCities)?"No active cities listed":"Select your address to check delivery");
  const departments=[["harvest","/categories/harvest-market.webp","Shop Fresh"],["feast","/categories/feast-market.webp","Order Food"],["mart","/categories/mart-market.webp","Shop Essentials"]];
  const mealSlots=["school","office","home"];
  const hygieneCards=[["fruit","explore"],["vegetable","check"],["kitchen","support"],["packing","bag"]].flatMap(([id,icon])=>slot(id)?[{section:slot(id),icon}]:[]);
  const delivery=slot("delivery");
  const moreValues=["value-responsible","value-support"].map(id=>slot(id)).filter(Boolean);
  const films=[...published.values()].filter(section=>section.slot!=="hero"&&mediaUrl(section.video,"video"));
  const partners=[["restaurant","support","/about/partner","Join as a restaurant"],["retail","store","/about/partner","Register your store"],["supplier","explore","/about/partner","Become a supplier"],["career","career","/about/careers","Explore careers"]];
  return <>
    <div className="lp-page" data-theme={settings.theme} data-save-data={typeof navigator!=="undefined"&&Boolean(navigator.connection?.saveData)}>
      <LandingHeader brand={brand} settings={settings}/>
      <main className="lp-main" ref={mainRef}>
        <section className="lp-hero">
          <div className="lp-hero-copy">
            <p className="lp-tagline">{brand.tagline||"Picked fresh. Made yours."}</p>
            <RotatingHeadline key={JSON.stringify(settings.words)+settings.animationEnabled+settings.animationSpeed+settings.animationStyle} heading={hero.heading} settings={settings} loading={loading}/>
            <p className="lp-hero-text">{hero.text}</p>
            <div className="lp-actions"><LandingLink to={settings.primaryTarget} className="lp-button">{settings.primaryLabel} <Arrow/></LandingLink>
              <LandingLink to={settings.secondaryTarget} className="lp-button lp-secondary">{settings.secondaryLabel}</LandingLink></div>
            <p className="lp-location"><Mark name="pin"/>{coverageText}</p>
          </div>
          <div className="lp-hero-art" data-mobile-position={hero.mobilePosition||"center"}>{mediaUrl(hero.video,"video")?<LandingVideo key={hero.video} section={hero} hero/>:<><LandingPhoto section={hero} fallback="/services/table-preview.jpg" secondaryFallback={mediaUrl(brand.landingPhoto,"image")} alt="Fresh produce and everyday food" priority mobile>
            <div className="lp-hero-fallback"><Mark name="explore"/></div>
          </LandingPhoto>{hero.caption&&<span className="lp-photo-caption">{hero.caption}</span>}</>}</div>
        </section>

        <LandingSections settings={settings}>
        <section data-group="departments" id="departments" className="lp-section" data-reveal>
          <div className="lp-section-title"><h2>{groupTitle("departments","One platform. Three experiences.")}</h2><Link className="lp-text-link" to="/shop">Explore marketplace <Arrow/></Link></div>
          <div className="lp-departments">{modes.map((mode,i)=>{
            const [id,photo,action]=departments[i],section=slot(id,true);
            return <Link key={id} to={mode.to} className={"lp-dept lp-"+id}>
              <CardVisual section={section} photo={photo} icon="bag" alt={mode.description}/>
              <div className="lp-card-copy"><h3>{section.heading}</h3><p>{section.text}</p><span>{section.ctaLabel||action} <Arrow/></span></div>
              </Link>;
          })}</div>
        </section>

        <section data-group="meals" className="lp-section" data-reveal>
          <div className="lp-section-title"><h2>{groupTitle("meals","ORGANIGO Meals")}</h2><Link className="lp-text-link" to="/kitchen?view=own">Explore menu <Arrow/></Link></div>
          <div className="lp-meals">{mealServices.map(([id,title,photo],i)=>{
            const section=slot(mealSlots[i],true);
            return <Link className="lp-meal" key={id} to={"/kitchen?view=own&meal="+encodeURIComponent(id)}>
              <CardVisual section={section} photo={"/categories/"+(i===1?"card-tiffin.jpg":photo)} icon="support" alt={title}/>
              <div className="lp-card-copy"><h3>{section.heading}</h3><p>{section.text}</p><span>{section.ctaLabel||"View menu"} <Arrow/></span></div>
            </Link>;
          })}</div>
        </section>

        {hygiene&&<section data-group="hygiene" id="hygiene" className="lp-section lp-hygiene" data-reveal>
          <div className="lp-section-title"><div><h2>{groupTitle("hygiene",hygiene.heading)}</h2><p>{hygiene.text}</p></div></div>
          {mediaUrl(hygiene.image,"image")&&<div className="lp-hygiene-banner"><LandingPhoto section={hygiene} alt="Food preparation illustration"/></div>}
          <div className="lp-hygiene-grid">{hygieneCards.map(({section,icon})=><article key={section.slot} className="lp-hygiene-card">
            <CardVisual section={section} photo={photos[section.slot]} icon={icon}/>
            <details><summary>{section.heading}</summary><p>{section.text}</p></details>
          </article>)}</div>
          {delivery&&<details className="lp-extra"><summary>{delivery.heading}</summary>
            {delivery.image&&<CardVisual section={delivery} icon="location"/>}<p>{delivery.text}</p></details>}
          <p className="lp-safety-note">Illustrative photos · Our preparation standards are not certification claims.</p>
        </section>}

        {films.length>0&&<section data-group="videos" className="lp-section" data-reveal>
          <div className="lp-section-title"><div><h2>{groupTitle("videos","Care in every step")}</h2><p>Published preparation and service videos. Media is illustrative unless identified as ORGANIGO operations.</p></div></div>
          <div className="lp-videos">{films.map(section=><LandingVideo section={section} key={section.slot+section.video}/>)}</div>
        </section>}

        {journey&&<section data-group="journey" id="journey" className="lp-section lp-journey" data-reveal>
          <div className="lp-section-title"><div><h2>{groupTitle("journey",journey.heading)}</h2><p>{journey.text}</p></div></div>
          <ol>{steps.map(([icon,id])=>{const step=slot(id);return step?<li key={id}><span className="lp-step-icon"><Mark name={icon}/></span><div><h3>{step.heading}</h3><p>{step.text}</p></div></li>:null;})}</ol>
          {mediaUrl(journey.image,"image")&&<div className="lp-hygiene-banner"><LandingPhoto section={journey} alt="Source-to-doorstep journey"/></div>}
        </section>}

        {daily&&<section data-group="daily" className="lp-daily" data-reveal>
          <div><strong className="lp-daily-brand">DAILY<span>+</span></strong><h2>{groupTitle("daily",daily.heading)}</h2><p>{daily.text}</p>
            <p className="lp-daily-note">Subscription preview · enrolment not yet open</p>
            <Link className="lp-button lp-light-button" to="/shop#daily-plans">{daily.ctaLabel||"Explore subscription plans"} <Arrow/></Link></div>
          <div className="lp-daily-art"><LandingPhoto section={daily} fallback="/categories/daily-market.webp" alt="Illustrative daily milk, produce and meal options"><Mark name="bag"/></LandingPhoto></div>
        </section>}

        <section data-group="opportunities" id="opportunities" className="lp-section lp-grow" data-reveal>
          <div className="lp-section-title"><div><h2>{groupTitle("opportunities","Grow with ORGANIGO")}</h2><p>{settings.growDescription}</p></div></div>
          <div className="lp-partners">{partners.map(([id,icon,to,action])=>{
            const section=slot(id);
            return section?<Link key={id} to={section.partnerTarget||to} className="lp-partner">
              <CardVisual section={section} icon={icon} photo={photos[id]}/>
              <div className="lp-card-copy"><h3>{section.heading}</h3><p>{section.text}</p><span>{section.ctaLabel||action} <Arrow/></span></div>
            </Link>:null;
          })}</div>
          <p className="lp-partner-note">Illustrative photos. Select a card for partnership or career information.</p>
        </section>

        {commitment&&<section data-group="commitment" className="lp-section lp-commitment" data-reveal>
          <div className="lp-section-title"><div><h2>{groupTitle("commitment",commitment.heading)}</h2><p>{commitment.text}</p></div></div>
          <div className="lp-values">{values.map(([icon,id])=>{const value=slot(id);return value?<article key={id} data-value={id}><Mark name={icon}/><div><h3>{value.heading}</h3><p>{value.text}</p></div></article>:null;})}</div>
          {moreValues.length>0&&<details className="lp-extra"><summary>Preparation &amp; support</summary>{moreValues.map(v=><p key={v.slot}><strong>{v.heading}</strong> · {v.text}</p>)}</details>}
          {mediaUrl(commitment.image,"image")&&<div className="lp-hygiene-banner"><LandingPhoto section={commitment} alt="Our commitment"/></div>}
        </section>}

        <section data-group="coverage" className="lp-coverage" data-reveal><span className="lp-step-icon"><Mark name="pin"/></span><div><h2>{groupTitle("coverage","Delivery & service coverage")}</h2><strong>{coverageText}</strong><p>{area}</p>
          {error&&<button type="button" className="lp-text-link" onClick={retry}>Retry service information</button>}</div><Link className="lp-button" to="/shop">Check delivery address <Arrow/></Link></section>
        </LandingSections>
      </main>
    </div>
    {!preview&&<Footer landing/>}
  </>;
}
