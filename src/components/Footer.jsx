import {useEffect,useState} from "react";
import useWebsiteContent from "../hooks/useWebsiteContent";
import PublishedWebsiteContent from "./website/PublishedWebsiteContent";
import BrandContacts from "../branding/BrandContacts";
import {useBrand} from "../branding/brand";
import {Link} from "react-router-dom";
import {fetchPublicMetadata} from "../services/productApi";
import {modes} from "../utils/entry.mjs";
import {shelfFor,serviceFor} from "../utils/storeCatalog";
import Grow from "./Grow";
import "../styles/customer/Footer.css";

// Structural navigation; the existing CMS remains the source of page titles and published copy.
const groups=[
  ["Explore ORGANIGO",[
    ...modes.map(m=>[m.label,m.to]),["DAILY+","/shop#daily-plans"],["ORGANIGO Meals","/kitchen?view=own"],["All departments","/shop"]
  ]],
  ["Company",[["About ORGANIGO","/about","overview"],["Careers","/about/careers","careers"],["Partner with ORGANIGO","/about/partner","partner"],["Business licences","/about/licenses","licenses"]]],
  ["Help & support",[["Help Centre","/about/help","help"],["Contact us","/about/contact","contact"],["FAQs","/about/faqs","faqs"],["Order support","/about/order-support","order-support"]]],
  ["Legal & policies",[["Delivery information","/about/delivery","delivery"],["Refund & cancellation","/about/refund","refund"],["Terms of service","/about/terms","terms"],["Privacy policy","/about/privacy","privacy"],["Open source licences","/about/open-source","open-source"]]]
];
function Arrow({up=false}){
  return <svg width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">{up?<path d="M12 19V5m-6 6 6-6 6 6"/>:<path d="m9 6 6 6-6 6"/>}</svg>;
}
function topOfPage(){
  window.scrollTo({top:0,behavior:window.matchMedia("(prefers-reduced-motion: reduce)").matches?"instant":"smooth"});
}
function BrowseCategories({desktop}){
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
  return <details className="directory-cats" onToggle={e=>{if(e.currentTarget.open)setOpened(true);}}>
    <summary>Browse categories<Arrow/></summary>
    {result.loading?<p role="status">Loading categories…</p>:result.error?<p role="alert">Categories unavailable. <button type="button" onClick={()=>{setResult({loading:true,categories:[],error:false});setAttempt(a=>a+1);}}>Retry</button></p>:
      <div className="directory-category-grid">{modes.map(m=>{
        const rows=result.categories.filter(c=>shelfFor(c.name,c.department)===m.name&&(!c.homepage||c.homepage==="Both"||c.homepage===(desktop?"Desktop":"Mobile")));
        return rows.length?<section key={m.name}><h3>{m.label}</h3>{rows.map(c=>{
          const params=new URLSearchParams({category:c.name,service:serviceFor(c.name)});
          return <Link key={c._id} to={m.to+"?"+params} onClick={topOfPage}>{c.name}</Link>;
        })}</section>:null;
      })}{!result.categories.length&&<p>No categories available right now.</p>}</div>}
  </details>;
}
export default function Footer({landing=false,showGrow=false}){
  const brand=useBrand();
  const {content,loading,error,retry}=useWebsiteContent("footer");
  const [desktop,setDesktop]=useState(()=>window.matchMedia("(min-width:761px)").matches);
  useEffect(()=>{
    const media=window.matchMedia("(min-width:761px)");
    const change=()=>setDesktop(media.matches);
    media.addEventListener("change",change);
    return ()=>media.removeEventListener("change",change);
  },[]);
  return <>
    {showGrow&&<Grow landing={landing} cards={content?.growCards}/>}
    <footer className="store-directory">
      <div className="directory-inner">
        <div className="directory-intro">
          <Link className="directory-logo" to="/shop" onClick={topOfPage}><img src={brand.logo} width={300} height={100} loading="lazy" decoding="async" alt={brand.name}/></Link>
          {brand.tagline&&<strong>{brand.tagline}</strong>}
          <button type="button" onClick={topOfPage} aria-label="Back to top"><Arrow up/> <span>Back to top</span></button>
        </div>
        <nav className="directory-grid" aria-label="Site directory">
          {groups.map(([title,links])=><details key={title} open={desktop||undefined} className="directory-group">
            <summary>{title}<Arrow/></summary>
            <div>{links.map(([label,path,slug])=><Link key={path} to={path} onClick={path.includes("#")?undefined:topOfPage}>{slug?content?.titles?.[slug]||label:label}</Link>)}</div>
          </details>)}
        </nav>
        <BrowseCategories desktop={desktop}/>
        <div className="directory-service">
          <strong>Service areas</strong>
          {loading?<span role="status">Checking availability…</span>:Array.isArray(content?.serviceCities)?content.serviceCities.length?<span>{content.serviceCities.join(" · ")}</span>:<span>No active areas listed.</span>:<span>Service areas temporarily unavailable.</span>}
          <Link to="/shop">Check your delivery address</Link>
        </div>
        <BrandContacts/>
        {!loading&&(error||!content)?<p role="status" className="directory-cms-error">Company information temporarily unavailable. <button type="button" onClick={retry}>Retry</button></p>:<PublishedWebsiteContent content={content} showTitle={false}/>}
        <div className="directory-end"><span>© {new Date().getFullYear()} {brand.name}. {brand.footer}</span></div>
      </div>
    </footer>
  </>;
}
