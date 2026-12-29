import { useEffect, useRef, useState } from "react";
import { cartIdentity } from "../utils/cartIdentity.mjs";
import { productForPack, addRoom, packGroup } from "../utils/catalogPack.mjs";
import { packQuote } from "../utils/packQuote.mjs";
import { packLabel } from "../utils/packLabel.mjs";

const money = n => "₹" + Number(n).toLocaleString("en-IN",{maximumFractionDigits:2});

export default function ProductPackDialog({listing, packs, cartQuantities, onClose, onAdd, Photo}) {
  const dialog = useRef(null);
  const [choice,setChoice] = useState(()=>(packs.find(p=>addRoom(p,cartQuantities.get(cartIdentity(productForPack(listing,p)))||0)>0)||packs[0])?.id);
  const [count,setCount] = useState(1);
  const pack = packs.find(p=>p.id===choice) || packs[0];
  const product = productForPack(listing,pack);
  const existing = cartQuantities.get(cartIdentity(product)) || 0;
  const room = addRoom(product,existing);
  const quantity = Math.min(count,room);
  const group = packGroup(pack || {});
  const groups = [...new Set(packs.map(packGroup))];
  const quote = pack ? packQuote(pack,existing+quantity) : null;
  useEffect(()=>{
    const el=dialog.current;
    if(!el) return;
    el.showModal();
    return ()=>{if(el.open) el.close();};
  },[]);
  const choose = p=>{setChoice(p.id);setCount(1);};
  return <dialog ref={dialog} className="og-pack-dialog" aria-labelledby="og-pack-title"
    onCancel={event=>{event.preventDefault();onClose();}}
    onClick={event=>{if(event.target===dialog.current){const r=dialog.current.getBoundingClientRect();if(event.clientX<r.left||event.clientX>r.right||event.clientY<r.top||event.clientY>r.bottom)onClose();}}}>
    <header className="og-pack-header">
      <div className="og-pack-photo"><Photo src={product.image} extras={product.images} alt={listing.name}/></div>
      <div><h2 id="og-pack-title">{listing.name}</h2><p>{listing.storeName || listing.category}</p></div>
      <button type="button" className="og-pack-close" onClick={onClose} aria-label="Close options" autoFocus><svg viewBox="0 0 24 24" width="20" height="20" stroke="currentColor" strokeWidth="2" fill="none"><path d="m6 6 12 12M18 6 6 18"/></svg></button>
    </header>
    {groups.length>1 && <div className="og-pack-section"><h3>Preparation</h3><div className="og-pack-groups">
      {groups.map(g=><button key={g} type="button" aria-pressed={g===group} onClick={()=>choose(packs.find(p=>packGroup(p)===g&&Number(p.stock)>0)||packs.find(p=>packGroup(p)===g))}>{g}</button>)}
    </div></div>}
    <div className="og-pack-section"><h3>Choose pack</h3><div className="og-pack-options">
      {packs.filter(p=>packGroup(p)===group).map(p=><button type="button" key={p.id} aria-pressed={p.id===pack?.id} onClick={()=>choose(p)}>
        <span>{packLabel(groups.length>1?String(p.unit).split("/").at(-1).trim():p.unit)}<small>{Number(p.stock)>0?"In stock":"Sold out"}</small></span><strong>{money(p.price)}</strong>
      </button>)}
    </div></div>
    {pack && <div className="og-pack-summary">
      <div className="og-pack-qty"><div><strong>Quantity to add</strong>{existing>0&&<small>{existing} already in your cart</small>}</div><div className="og-pack-stepper">
        <button type="button" aria-label="Decrease quantity" disabled={quantity<=1} onClick={()=>setCount(quantity-1)}>−</button><span>{quantity}</span><button type="button" aria-label="Increase quantity" disabled={quantity>=room} onClick={()=>setCount(quantity+1)}>+</button>
      </div></div>
      {room===0?<p role="status">{Number(pack.stock)>0?"Stock limit reached":"This pack is sold out"}</p>:
        <><div className="og-pack-cost"><span>{existing>0?"Updated cart line total":"Total"} · {money(quote.price)}/pack</span><strong>{money(quote.total)}</strong></div>
        {quote.fee>0&&<small>Includes {money(quote.fee)} preparation charge</small>}
        {quote.saved>0&&<small className="og-pack-saving">Bulk saving {money(quote.saved)}</small>}
        {pack.bulkMin>0&&quote.saved===0&&<small>Buy {pack.bulkMin} packs for bulk savings</small>}</>}
      <button type="button" className="og-pack-confirm" disabled={!quantity} onClick={()=>onAdd(pack.id,quantity)}>Add {quantity || ""} {quantity===1?"pack":"packs"} to cart</button>
    </div>}
  </dialog>;
}
