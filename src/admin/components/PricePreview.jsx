import {useState} from "react";
import {previewPrice} from "../utils/previewPrice.mjs";
const rupees=n=>"₹"+(n/100).toFixed(2);
export default function PricePreview({variants,options,bulk}) {
  const [qty,setQty]=useState("1");
  const [choice,setChoice]=useState("");
  const [gst,setGst]=useState("");
  const option=options.find((o,i)=>String(i)===choice&&o.isActive);
  return <section className="pi-panel">
    <h4>Price preview</h4>
    <div className="pi-grid">
      <label className="pi-field">Packs<input type="number" min="1" max="10000" value={qty} onChange={e=>setQty(e.target.value)}/></label>
      <label className="pi-field">Preparation<select value={option?choice:""} onChange={e=>setChoice(e.target.value)}>
        <option value="">No preparation</option>
        {options.map((o,i)=>o.isActive&&<option key={i} value={i}>{o.name||"Option "+(i+1)}</option>)}
      </select></label>
      <label className="pi-field">Included GST % on goods (optional)<input type="number" min="0" max="100" step="0.01" value={gst} onChange={e=>setGst(e.target.value)}/></label>
    </div>
    <p>Estimate only. GST is included in the goods price. Delivery and any tax on extra services are excluded.</p>
    <div aria-live="polite">{variants.map((v,i)=>{
      const p=previewPrice(v,qty,option,gst,bulk);
      return <p key={i}><strong>{v.name||"Pack "+(i+1)} · {v.packQuantity} {v.packUnit}</strong><br/>
        {p?<>{qty} × {rupees(p.unit)} · Preparation {rupees(p.prep)} · Packaging {rupees(p.packs)} · <strong>Total {rupees(p.total)}</strong>
          {p.tax!==null&&<> · GST included {rupees(p.tax)}</>}</>:"Check pack size, price, preparation unit and quantity."}</p>;
    })}</div>
  </section>;
}
