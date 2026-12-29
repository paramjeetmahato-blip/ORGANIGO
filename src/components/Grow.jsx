import {useState} from "react";
import {Link} from "react-router-dom";

function GrowIcon({type}){
  return <svg viewBox="0 0 48 48" width="58" height="58" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">{type==="partner"?<><path d="M7 21h34L36 8H12L7 21Zm3 0v19h28V21M21 40V29h10v11"/><path d="M7 21c0 7 9 7 9 0 0 7 9 7 9 0 0 7 9 7 9 0 0 7 7 7 7 0"/></>:<><path d="M8 16h32v24H8zM17 16v-5a3 3 0 0 1 3-3h8a3 3 0 0 1 3 3v5M8 25h32M21 25v4h6v-4"/></>}</svg>;
}
function GrowVisual({card,type}){
  const [failed,setFailed]=useState(false);
  return card?.image&&!failed?<img src={card.image} width={160} height={120} loading="lazy" decoding="async" alt={card.altText||""} onError={()=>setFailed(true)}/>:<GrowIcon type={type}/>;
}
export default function Grow({cards}){
  const items=[
    ["partner","Become a partner","Restaurants, farms & local shops","Partner with us"],
    ["careers","Work with us","Delivery, kitchen & store teams","Explore careers"]
  ];
  return <section className="directory-grow" aria-label="Grow with ORGANIGO">
    <h2>Grow with ORGANIGO</h2>
    <div>{items.map(([key,title,description,action])=><Link key={key} to={"/about/"+key}>
      <span><strong>{title}</strong><small>{description}</small><b>{action} →</b></span>
      <GrowVisual key={cards?.[key]?.image||key} card={cards?.[key]} type={key}/>
    </Link>)}</div>
  </section>;
}
