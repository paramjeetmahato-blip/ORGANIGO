export function showLanding(location) {
  return location.pathname === "/" &&
    [...new URLSearchParams(location.search).keys()].every(key => /^(utm_[a-z0-9_]+|srsltid|gclid|gclsrc|fbclid|wbraid|gbraid)$/i.test(key)) &&
    (!location.hash || ["#departments","#hygiene","#journey","#opportunities"].includes(location.hash)) && !location.state;
}

export const modes = [
  {name:"Fresh",label:"Harvest",subtitle:"Fresh & Healthy",color:"#16823B",to:"/fresh",description:"Fruits & Vegetables"},
  {name:"Kitchen",label:"Feast",subtitle:"Food & Meals",color:"#F07818",to:"/kitchen",description:"Freshly Prepared Food"},
  {name:"Mart",label:"Mart",subtitle:"Daily Essentials",color:"#3564D8",to:"/mart",description:"Everyday Essentials"}
];

export function department(path, legacy) {
  const route = path.toLowerCase().replace(/\/$/, "");
  const canonical = route === "/food" ? "/kitchen" : route === "/market" ? "/mart" : route;
  const label = legacy === "Food" ? "Kitchen" : legacy === "Market" ? "Mart" : legacy;
  return modes.find(m => m.to === canonical) || modes.find(m => m.name === label || m.label === label);
}

export function isShop(path) {
  return /^\/(shop\/?)?$/i.test(path) || Boolean(department(path));
}

export function modeFor(category, service = "Grocery") {
  category = String(category ?? "").trim().replace(/[-_]+/g, " ");
  if (/^(fresh cut|pre cut|cut fruits?|cut vegetables?|peeling)\b/i.test(category)) return "Fresh";
  if (/^(kitchen|salads? & juices?|(?:fresh |fruit |vegetable )?(?:salads?|juices?))$/i.test(category) || service === "Juices & Beverages") return "Kitchen";
  if (/^food$/i.test(category) || service === "School Tiffin" || /\b(lunch|tiffins?|meals?|restaurants?|kitchen meals)\b/i.test(category)) return "Kitchen";
  if (/^(fresh|fresh fruits?|fresh vegetables?)$/i.test(category) || service !== "Grocery" || /^(fruits?(&| and | & )vegetables?|fruits?|vegetables?|custom cutting)$/i.test(category)) return "Fresh";
  return "Mart";
}

export function partnerStores(rows) {
  const stores = new Map();
  for (const row of rows) {
    if (row.isPartner === true && row.storeId && row.storeName && row.stock > 0 && row.isActive !== false)
      stores.set(row.storeId, row.storeName);
  }
  return stores;
}

const preferenceKey="organigo.shopping.v1";
const modeKey="organigo.entryMode.v1";
const validMode=value=>["landing","shop","smart"].includes(value);
function read(key){try{return localStorage.getItem(key);}catch{return null;}}
function write(key,value){try{localStorage.setItem(key,value);}catch{/* Browser storage is optional. */}}
export function rememberShopping(){write(preferenceKey,"1");}
export function prefersShopping(){return read(preferenceKey)==="1";}
export function entryMode(content){
  const mode=content?.landingSettings?.entryMode;
  if(validMode(mode)){
    write(modeKey,mode);
    return mode;
  }
  const cached=read(modeKey);
  return validMode(cached)?cached:"smart";
}
export function shopDestination(location,mode,customer,preferred=prefersShopping()){
  if(!showLanding(location)||location.hash||mode==="landing")return null;
  if(mode==="shop"||customer||preferred)return {pathname:"/shop",search:location.search,hash:location.hash};
  return null;
}

// StrictMode remounts share one pending public CMS read. Revisit revalidates.
let pendingEntry;
export function loadEntry(fetchPage){
  if(!pendingEntry){
    pendingEntry=Promise.resolve().then(()=>fetchPage("landing",AbortSignal.timeout(3500)))
      .then(content=>({content,mode:entryMode(content),error:!content}))
      .catch(()=>({content:null,mode:entryMode(null),error:true}))
      .finally(()=>{pendingEntry=undefined;});
  }
  return pendingEntry;
}
