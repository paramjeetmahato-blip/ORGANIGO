const factors={KG:1,GRAM:0.001,MG:0.000001,QUINTAL:100,TONNE:1000};
const pieces={PIECE:1,PAIR:2,HALF_DOZEN:6,DOZEN:12};
export function previewPrice(v, quantity, option, gst, bulk) {
  const count=Number(quantity);
  if(!Number.isSafeInteger(count)||count<1||count>10000||!(Number(v.packQuantity)>0)) return null;
  function money(x){
    return /^\d+(\.\d{1,2})?$/.test(String(x)) ? Math.round(Number(x)*100) : NaN;
  }
  let unit=money(v.sellingPrice), threshold=1;
  for(const tier of bulk?v.bulkPriceTiers:[]){
    const min=Number(tier.minQuantity);
    if(!Number.isSafeInteger(min)||min<2) return null;
    if(count>=min && min>threshold){unit=money(tier.price);threshold=min;}
  }
  const factor=option?.chargeBasis==="PER_KG"?factors[v.packUnit]:
    option?.chargeBasis==="PER_PIECE"?pieces[v.packUnit]:1;
  const multiplier=option && option.chargeBasis!=="PER_PACK"?factor*Number(v.packQuantity):1;
  const prep=option?Math.round(money(option.charge)*count*multiplier):0;
  const packs=money(v.packagingCharge)*count;
  const goods=unit*count;
  const total=goods+packs+prep;
  const rate=gst===""||gst==null?null:money(gst);
  if(!Number.isSafeInteger(total)||!Number.isSafeInteger(money(v.sellingPrice))||
    (rate!==null&&(!Number.isSafeInteger(rate)||rate>10000))) return null;
  return {unit,goods,packs,prep,total,tax:rate===null?null:Math.round(goods*rate/(10000+rate))};
}
