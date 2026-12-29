import {Link} from "react-router-dom";
export default function Grow({landing=false}){
 return <section className="lm-grow">
   <h2>Grow with ORGANIGO</h2>
   <div>
     <Link to="/about/partner"><span><strong>{landing?"Your business. Our marketplace.":"Become a partner"}</strong>
       <small>Restaurants, farms &amp; local shops</small>Partner with us →</span><img loading="lazy" src="/categories/market-preview.jpg" alt=""/></Link>
     <Link to="/about/careers"><span><strong>{landing?"Grow your career with ORGANIGO.":"Work with us"}</strong>
       <small>Delivery, kitchen &amp; store teams</small>Explore careers →</span><img loading="lazy" src="/categories/produce-preview.jpg" alt=""/></Link>
   </div>
 </section>
}
