const defaults = require("../config/landingSettings.json");
const targets = ["/shop", "#departments", "/about", "/about/help", "/about/partner", "/about/careers", "/fresh", "/kitchen", "/mart", "/shop#daily-plans"];
function invalid(){throw Object.assign(new Error("Invalid landing settings."),{status:400});}
function str(value, max, empty=false){
  if(typeof value!=="string"||value.length>max||(!empty&&!value.trim()))invalid();
  return value.trim();
}
function bool(value){if(typeof value!=="boolean")invalid();return value;}
function pick(value, choices){if(!choices.includes(value))invalid();return value;}
function discovery(rows){
  if(!Array.isArray(rows)||rows.length!==defaults.discovery.length||
     new Set(rows.map(row=>row?.id)).size!==rows.length)invalid();
  const limit=n=>{if(!Number.isInteger(n)||n<1||n>24)invalid();return n;};
  const slots=require("../config/landingDefaults.json").sections.map(s=>s.slot);
  return rows.map(row=>{
    if(!row||!defaults.discovery.some(d=>d.id===row.id))invalid();
    return {id:row.id,title:str(row.title,60),description:str(row.description,120,true),
      enabled:bool(row.enabled),mobile:limit(row.mobile),desktop:limit(row.desktop),
      categories:str(row.categories,240,true),products:str(row.products,600,true),
      photo:pick(row.photo,["",...slots])};
  });
}
function validateLandingSettings(input){
  if(input===undefined||input===null)return structuredClone(defaults);
  if(typeof input!=="object"||Array.isArray(input))invalid();
  const s={...defaults,...input};
  if(!Array.isArray(s.words)||s.words.length<1||s.words.length>4)invalid();
  if(!Number.isInteger(s.animationSpeed)||s.animationSpeed<600||s.animationSpeed>1100)invalid();
  if(!Array.isArray(s.navigation)||s.navigation.length>4)invalid();
  if(!Array.isArray(s.groups)||s.groups.length!==defaults.groups.length)invalid();
  const ids=s.groups.map(g=>g?.id);
  if(new Set(ids).size!==ids.length||ids.some(id=>!defaults.groups.some(g=>g.id===id)))invalid();
  return {
    discovery:discovery(s.discovery),
    entryMode:pick(s.entryMode,["landing","shop","smart"]),
    theme:pick(s.theme,["forest","sage","cream"]),
    animationEnabled:bool(s.animationEnabled),
    animationStyle:pick(s.animationStyle,["rise","fade"]),
    animationSpeed:s.animationSpeed,
    words:s.words.map(w=>str(w,24)),
    primaryLabel:str(s.primaryLabel,32),
    primaryTarget:pick(s.primaryTarget,targets),
    secondaryLabel:str(s.secondaryLabel,32),
    secondaryTarget:pick(s.secondaryTarget,targets),
    navigation:s.navigation.map(n=>{
      if(!n||typeof n!=="object")invalid();
      return {label:str(n.label,32),target:pick(n.target,targets),enabled:bool(n.enabled)};
    }),
    groups:s.groups.map(g=>({id:g.id,title:str(g.title,100,true),enabled:bool(g.enabled)})),
    growDescription:str(s.growDescription,180,true)
  };
}
module.exports={validateLandingSettings,targets};
