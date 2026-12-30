import landing from "../../../../../backend/config/landingDefaults.json";
const slots=landing.sections.map(row=>row.slot);
import defaults from "../../../../../backend/config/landingSettings.json";
const targets=["/shop","#departments","/about","/about/help","/about/partner","/about/careers","/fresh","/kitchen","/mart","/shop#daily-plans"];
const groupNames={departments:"Departments",meals:"ORGANIGO Meals",hygiene:"Hygiene & Food Safety",videos:"Videos",journey:"Source-to-doorstep",daily:"DAILY+ Promotions",opportunities:"Partners & Careers",commitment:"Our commitment",coverage:"Service coverage"};
export function landingSettings(value){return {...defaults,...value};}
function Target({value,onChange}){return <select value={value} onChange={e=>onChange(e.target.value)}>{targets.map(t=><option key={t}>{t}</option>)}</select>;}
export default function LandingSettings({value,onChange,publishedMode,dirty}){
  const s=landingSettings(value);
  const update=(field,v)=>onChange({...s,[field]:v});
  const changeItem=(field,index,key,v)=>update(field,s[field].map((item,i)=>i===index?{...item,[key]:v}:item));
  function move(i,d){const groups=[...s.groups];if(!groups[i+d])return;[groups[i],groups[i+d]]=[groups[i+d],groups[i]];update("groups",groups);}
  function moveShelf(i,d){
    const rows=[...s.discovery];
    [rows[i],rows[i+d]]=[rows[i+d],rows[i]];
    update("discovery",rows);
  }
  return <div className="wc-landing-settings">
    <details><summary>Shopping homepage · /shop</summary>
      <p>Use published section photos from Website Media. Theme and motion follow the website settings.</p>
      {s.discovery.map((row,i)=>{
        const set=(key,v)=>changeItem("discovery",i,key,v);
        return <fieldset key={row.id}><legend>{row.id}</legend>
          <label><input type="checkbox" checked={row.enabled} onChange={e=>set("enabled",e.target.checked)}/> Visible</label>
          <button type="button" disabled={!i} onClick={()=>moveShelf(i,-1)}>Move up</button>
          <button type="button" disabled={i===s.discovery.length-1} onClick={()=>moveShelf(i,1)}>Move down</button>
          <label>Heading<input required maxLength={60} value={row.title} onChange={e=>set("title",e.target.value)}/></label>
          <label>Description<input maxLength={120} value={row.description} onChange={e=>set("description",e.target.value)}/></label>
          <label>Promotional photo<select value={row.photo} onChange={e=>set("photo",e.target.value)}>
            <option value="">Automatic</option>{slots.map(slot=><option key={slot}>{slot}</option>)}
          </select></label>
          {row.id!=="daily"&&["mobile","desktop"].map(k=><label key={k}>{k} item limit<input type="number" min="1" max="24" value={row[k]||""} onChange={e=>set(k,Number(e.target.value))}/></label>)}
          {["Fresh","Mart"].includes(row.id)&&<label>Featured category names, comma separated<input maxLength={240} value={row.categories} onChange={e=>set("categories",e.target.value)}/></label>}
          {["Fresh","Mart","Kitchen"].includes(row.id)&&<label>Featured product IDs, comma separated<input maxLength={600} value={row.products} onChange={e=>set("products",e.target.value)}/></label>}
        </fieldset>;
      })}
    </details>
    <fieldset className="wc-entry">
      <legend>Website Entry Settings</legend>
      <small>Published mode · {({landing:"Always Landing",shop:"Always Shopping",smart:"Smart Entry"})[publishedMode]}
        {dirty?" · Unsaved draft changes":s.entryMode!==publishedMode?" · Draft awaiting publication":""}</small>
      <div className="wc-setting-grid">
        {[
          ["smart","Smart Entry","First visit opens the landing page. Returning shoppers and signed-in customers go to the shop.","M4 5h4l8 14h5M4 19h4l8-14h5M18 2l3 3-3 3m0 8 3 3-3 3"],
          ["landing","Always Landing","Open the corporate page at the main website address.","M3 10l9-7 9 7v11H3zM9 21v-8h6v8"],
          ["shop","Always Shopping","Open the shop even on the first visit.","M4 8h16l1 13H3zM8 9V6a4 4 0 0 1 8 0v3"]
        ].map(([id,label,description,path])=><label key={id} data-selected={s.entryMode===id}>
          <input type="radio" name="websiteEntry" checked={s.entryMode===id} onChange={()=>update("entryMode",id)}/>
          <svg aria-hidden="true" width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinejoin="round"><path d={path}/></svg>
          <strong>{label}</strong><small>{description}</small>
        </label>)}
      </div>
    </fieldset>
    <details open><summary>Theme & hero animation</summary>
      <div className="wc-setting-grid">
        <label>Approved theme<select value={s.theme} onChange={e=>update("theme",e.target.value)}><option value="forest">Forest green</option><option value="sage">Soft sage</option><option value="cream">Warm cream</option></select></label>
        <label><input type="checkbox" checked={s.animationEnabled} onChange={e=>update("animationEnabled",e.target.checked)}/> Enable finite headline animation</label>
        <label>Animation style<select value={s.animationStyle} onChange={e=>update("animationStyle",e.target.value)}><option value="rise">Rise</option><option value="fade">Fade</option></select></label>
        <label>Word interval (ms)<input type="number" min={600} max={1100} step={100} value={s.animationSpeed} onChange={e=>update("animationSpeed",Number(e.target.value))}/></label>
        <label>Animated words (1–4, one per line, 24 characters each)<textarea rows={4} value={s.words.join("\n")} onChange={e=>update("words",e.target.value.split("\n"))}/></label>
      </div>
      <small>Sequence ends automatically; no looping. Reduced motion and data saver use a static headline.</small>
    </details>
    <details><summary>Header navigation & hero calls to action</summary>
      <p>Logo, contact and social links are managed by the existing Brand Management settings; Footer content has its own Website Management entry.</p>
      {["primary","secondary"].map(key=><div className="wc-setting-grid" key={key}><label>{key} button label<input maxLength={32} value={s[key+"Label"]} onChange={e=>update(key+"Label",e.target.value)}/></label><label>Approved destination<Target value={s[key+"Target"]} onChange={v=>update(key+"Target",v)}/></label></div>)}
      {s.navigation.map((item,i)=><div key={i} className="wc-setting-grid"><label>Navigation label<input maxLength={32} value={item.label} onChange={e=>changeItem("navigation",i,"label",e.target.value)}/></label><label>Destination<Target value={item.target} onChange={v=>changeItem("navigation",i,"target",v)}/></label><label><input type="checkbox" checked={item.enabled} onChange={e=>changeItem("navigation",i,"enabled",e.target.checked)}/> Visible</label><button type="button" onClick={()=>update("navigation",s.navigation.filter((_,j)=>j!==i))}>Remove link</button></div>)}
      <button type="button" disabled={s.navigation.length>=4} onClick={()=>update("navigation",[...s.navigation,{label:"Explore marketplace",target:"/shop",enabled:true}])}>Add navigation link</button>
    </details>
    <details><summary>Section visibility & order</summary>
      <small>Header and hero remain at the top. The main sections follow this order on all screen sizes. Live footer and shopping navigation remain independent.</small>
      {s.groups.map((g,i)=><div key={g.id} className="wc-setting-grid wc-group-setting"><label><input type="checkbox" checked={g.enabled} onChange={e=>changeItem("groups",i,"enabled",e.target.checked)}/> {groupNames[g.id]}</label><label>Section title (blank uses default heading)<input maxLength={100} value={g.title} onChange={e=>changeItem("groups",i,"title",e.target.value)}/></label><div><button type="button" aria-label={"Move "+groupNames[g.id]+" up"} disabled={i===0} onClick={()=>move(i,-1)}>Up</button> <button type="button" aria-label={"Move "+groupNames[g.id]+" down"} disabled={i===s.groups.length-1} onClick={()=>move(i,1)}>Down</button></div></div>)}
      <label>Grow section description<textarea rows={2} maxLength={180} value={s.growDescription} onChange={e=>update("growDescription",e.target.value)}/></label>
    </details>
  </div>;
}
