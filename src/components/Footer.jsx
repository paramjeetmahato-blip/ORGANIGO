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

// Structural navigation; the existing CMS remains the source of page titles and published copy.
const groups=[
  ["Explore ORGANIGO",[
    ["All departments","/shop"],["ORGANIGO Meals","/kitchen?view=own"],["DAILY+ plans","/shop#daily-plans"]
  ]],
  ["Company",[["About ORGANIGO","/about","overview"],["Careers","/about/careers","careers"],["Partner with ORGANIGO","/about/partner","partner"],["Business licences","/about/licenses","licenses"]]],
  ["Help & support",[["Help Centre","/about/help","help"],["Contact us","/about/contact","contact"],["FAQs","/about/faqs","faqs"],["Order support","/about/order-support","order-support"]]],
  ["Legal & policies",[["Delivery information","/about/delivery","delivery"],["Refund & cancellation","/about/refund","refund"],["Terms of service","/about/terms","terms"],["Privacy policy","/about/privacy","privacy"],["Open source licences","/about/open-source","open-source"]]]
];
const groupIcons=["explore","company","support","legal"];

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

function DirectoryGroup({desktop,title,icon,links,content,open,onToggle}){
  return <DirectoryAccordion title={title} icon={icon} staticOpen={desktop} open={open} onToggle={onToggle} className="directory-group">
    {links.map(([label,path,slug])=><Link key={path} to={path} onClick={path.includes("#")?undefined:topOfPage}>{slug?content?.titles?.[slug]||label:label}</Link>)}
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
export default function Footer({landing=false,showGrow=false}){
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
  // Group authored service-area copy with live service cities instead of
  // displaying a second service-area heading. Other published CMS content stays intact.
  const isServiceSection=section=>/^(?:service areas?|delivery areas?|cities we serve)$/i.test(section.heading?.trim()||"");
  const serviceSections=content?.sections?.filter(isServiceSection)||[];
  const otherContent=content?{...content,sections:(content.sections||[]).filter(section=>!isServiceSection(section))}:null;
  const cities=Array.isArray(content?.serviceCities)?[...new Set(content.serviceCities)]:null;
  const cityText=cities?.join(" · ");
  const normalized=value=>String(value||"").trim().toLowerCase().replace(/\s+/g," ");
  const serviceCopy=serviceSections.filter(section=>!(
    cityText && !section.image && !section.video && normalized(section.text)===normalized(cityText)
  ));
  return <>
    {showGrow&&<Grow landing={landing} cards={content?.growCards}/>}
    <footer className="store-directory">
      <div className="directory-inner">
        <nav className="directory-shortcuts" aria-label="Departments">
          {modes.map(({label,to},i)=><Link key={to} to={to} onClick={topOfPage}>
            <ShopIcon name={["sprout","chef","basket"][i]}/>
            <span><strong>{label}</strong><small>{["Farm-fresh produce","Freshly cooked meals","Everyday essentials"][i]}</small></span>
            <ShopIcon name="northeast"/>
          </Link>)}
        </nav>
        <nav className="directory-grid" aria-label="Site directory">
          {groups.map(([title,links],index)=><DirectoryGroup key={title} open={active===index} onToggle={()=>setActive(old=>old===index?null:index)} desktop={desktop} title={title} icon={groupIcons[index]} links={links} content={content}/>)}
        </nav>
        <div className="directory-service">
          <ShopIcon name="location"/>
          {loading?<span role="status">Checking availability…</span>:cities?cities.length?<span>Serving {cityText}</span>:<span>No active areas listed.</span>:<span>Service areas temporarily unavailable.</span>}
          <Link to="/shop" onClick={topOfPage}>Check address <ShopIcon name="forward"/></Link>
          {serviceCopy.length>0&&<div className="directory-service-copy"><PublishedWebsiteContent content={{...content,sections:serviceCopy}} showTitle={false}/></div>}
        </div>
        {!loading&&(error||!content)?<p role="status" className="directory-cms-error">Company information temporarily unavailable. <button type="button" onClick={retry}>Retry</button></p>:<PublishedWebsiteContent content={otherContent} showTitle={false}/>}
      </div>
      <div className="directory-strip"><div className="directory-inner">
        <div className="directory-intro">
          <Link className="directory-logo" to="/shop" onClick={topOfPage}><img src={brand.logo} width={300} height={100} loading="lazy" decoding="async" alt={brand.name}/></Link>
          {brand.tagline&&<strong>{brand.tagline}</strong>}
          <button type="button" onClick={topOfPage} aria-label="Back to top"><ShopIcon name="up"/> <span>Back to top</span></button>
        </div>
        <BrandContacts/>
        <div className="directory-end"><span>© {new Date().getFullYear()} {brand.name}. {brand.footer}</span></div>
      </div></div>
    </footer>
  </>;
}
