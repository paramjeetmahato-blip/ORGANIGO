import {useEffect,useId,useState} from "react";
import useWebsiteContent from "../hooks/useWebsiteContent";
import PublishedWebsiteContent from "./website/PublishedWebsiteContent";
import BrandContacts from "../branding/BrandContacts";
import {useBrand} from "../branding/brand";
import {Link} from "react-router-dom";
import {fetchPublicMetadata} from "../services/productApi";
import {modes} from "../utils/entry.mjs";
import {shelfFor,serviceFor} from "../utils/storeCatalog";
import Grow from "./Grow";
import ShopIcon from "./ShopIcon";
import "../styles/customer/Footer.css";

import {readFooterNavigation} from "./website/footerNavigation.mjs";

// One panel for both breakpoints; collapsed links are inert during the animation.
function DirectoryAccordion({title,icon,staticOpen=false,open,onToggle,children,className=""}){
  const panelId=useId();
  const expanded=staticOpen||open;
  const label=<><span className="directory-icon"><ShopIcon name={icon}/></span><span>{title}</span></>;
  return <section className={"directory-accordion "+className} data-expanded={expanded}>
    <h2 className="directory-heading">
      {staticOpen?<span className="directory-heading-label">{label}</span>:
        <button type="button" className="directory-toggle" aria-expanded={expanded} aria-controls={panelId} onClick={onToggle}>
          {label}<span className="directory-chevron"><ShopIcon name="chevronDown"/></span>
        </button>}
    </h2>
    <div id={panelId} className="directory-panel" inert={!expanded}>
      <div className="directory-panel-clip"><div className="directory-panel-content">{children}</div></div>
    </div>
  </section>;
}

function DirectoryGroup({desktop,title,icon,links,open,onToggle}){
  return <DirectoryAccordion title={title} icon={icon} staticOpen={desktop} open={open} onToggle={onToggle} className="directory-group">
    {links.map(({label,path,id})=><Link key={id} to={path} onClick={path.includes("#")?undefined:topOfPage}>{label}</Link>)}
    {icon==="explore"&&<BrowseCategories desktop={desktop}/>}
  </DirectoryAccordion>;
}

function topOfPage(){
  window.scrollTo({top:0,behavior:window.matchMedia("(prefers-reduced-motion: reduce)").matches?"instant":"smooth",left:0});
}
function BrowseCategories({desktop}){
  const [open,setOpen]=useState(false);
  const [opened,setOpened]=useState(false);
  const [attempt,setAttempt]=useState(0);
  const [result,setResult]=useState({loading:true,categories:[],error:false});
  useEffect(()=>{
    if(!opened)return;
    let current=true;
    fetchPublicMetadata("/categories",{},300000).then(data=>{
      if(!data?.success||!Array.isArray(data.categories))throw Error("Categories unavailable");
      if(current)setResult({loading:false,error:false,categories:data.categories.filter(c=>c.isActive===true&&!c.parentCategory&&c.homepage!=="Hidden"&&typeof c.name==="string")});
    }).catch(()=>{if(current)setResult({loading:false,error:true,categories:[]});});
    return ()=>{current=false;};
  },[opened,attempt]);
  return <DirectoryAccordion title="Browse categories" icon="categories" open={open} onToggle={()=>{setOpen(v=>!v);setOpened(true);}} className="directory-cats">
    {result.loading?<p role="status">Loading categories…</p>:result.error?<p role="alert">Categories unavailable. <button type="button" onClick={()=>{setResult({loading:true,categories:[],error:false});setAttempt(a=>a+1);}}>Retry</button></p>:
      <div className="directory-category-grid">{modes.map(m=>{
        const rows=result.categories.filter(c=>shelfFor(c.name,c.department)===m.name&&(!c.homepage||c.homepage==="Both"||c.homepage===(desktop?"Desktop":"Mobile")));
        return rows.length?<section key={m.name}><h3>{m.label}</h3>{rows.map(c=>{
          const params=new URLSearchParams({category:c.name,service:serviceFor(c.name)});
          return <Link key={c._id} to={m.to+"?"+params} onClick={topOfPage}>{c.name}</Link>;
        })}</section>:null;
      })}{!result.categories.length&&<p>No categories available right now.</p>}</div>}
  </DirectoryAccordion>;
}
export default function Footer({showGrow=false}){
  const [active,setActive]=useState(null);
  const brand=useBrand();
  const {content,loading,error,retry}=useWebsiteContent("footer");
  const [desktop,setDesktop]=useState(()=>window.matchMedia("(min-width:761px)").matches);
  useEffect(()=>{
    const media=window.matchMedia("(min-width:761px)");
    const change=()=>setDesktop(media.matches);
    media.addEventListener("change",change);
    return ()=>media.removeEventListener("change",change);
  },[]);
  const groups=readFooterNavigation(content?.navigation);
  const cities=Array.isArray(content?.serviceCities)?[...new Set(content.serviceCities)]:null;
  const cityText=cities?.join(" · ");
  // Only explicitly published footer content is displayed; legacy template copy is not.
  const publishedFooter=content?.publishedAt&&content.sections?.length?content:null;
  return <>
    {showGrow&&groups.length>0&&<Grow cards={content?.growCards} links={groups.find(group=>group.id==="company")?.links}/>}
    <footer className="store-directory">
      <div className="directory-inner">
        <nav className="directory-shortcuts" aria-label="Departments">
          {modes.map(({label,to},i)=><Link key={to} to={to} onClick={topOfPage}>
            <ShopIcon name={["sprout","chef","basket"][i]}/>
            <strong>{label}</strong>
            <ShopIcon name="northeast"/>
          </Link>)}
        </nav>
        <nav className="directory-grid" aria-label="Site directory">
          {groups.map(({id,title,links})=><DirectoryGroup key={id} open={active===id} onToggle={()=>setActive(old=>old===id?null:id)} desktop={desktop} title={title} icon={id} links={links}/>)}
          {groups.length===0&&<div className="directory-fallback"><Link to="/about">About</Link><Link to="/about/privacy">Privacy policy</Link><Link to="/about/terms">Terms</Link><Link to="/about/refund">Refunds</Link><Link to="/account/support">Help &amp; support</Link></div>}
        </nav>
        <div className="directory-service">
          <ShopIcon name="location"/>
          {loading?<span role="status">Checking availability…</span>:cities?cities.length?<span>Serving {cityText}</span>:<span>No active areas listed.</span>:<span>Service areas temporarily unavailable.</span>}
          <Link to="/shop" onClick={topOfPage}>Check address <ShopIcon name="forward"/></Link>
        </div>
        {!loading&&(error||groups.length===0)&&<p role="status" className="directory-cms-error">Directory temporarily unavailable. <button type="button" onClick={retry}>Retry</button></p>}
        {publishedFooter&&<details className="directory-published"><summary>{publishedFooter.title}</summary><PublishedWebsiteContent content={publishedFooter} showTitle={false}/></details>}
      </div>
      <div className="directory-strip"><div className="directory-inner">
        <div className="directory-intro">
          <Link className="directory-logo" to="/shop" onClick={topOfPage}><img src={brand.logo} width={300} height={100} loading="lazy" decoding="async" alt={brand.name}/></Link>
          <button type="button" onClick={topOfPage} aria-label="Back to top"><ShopIcon name="up"/> <span>Back to top</span></button>
        </div>
        <BrandContacts/>
        <div className="directory-end"><span>© {new Date().getFullYear()} {brand.name}. {brand.footer}</span></div>
      </div></div>
    </footer>
  </>;
}
