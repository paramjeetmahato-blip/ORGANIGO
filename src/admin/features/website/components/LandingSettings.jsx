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
  return <div className="wc-landing-settings">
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
