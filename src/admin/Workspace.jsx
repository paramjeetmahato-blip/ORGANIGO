import {useEffect,useState} from "react";
import {Navigate,useLocation} from "react-router-dom";
import {getToken,getUser} from "../utils/auth";
import {adminTab,assignedPortals} from "./routes.mjs";
import API from "../services/api";

export default function Workspace({panel:Panel}) {
  const token=getToken(),role=getUser()?.role;
  const {pathname,search}=useLocation();
  const root="/"+pathname.split("/")[1];
  const login=<Navigate replace to={["/super-admin","/store-admin","/franchise","/partner"].includes(root)?root+"/login":"/admin-login"} state={{from:pathname+search}}/>;
  const [selection,setSelection]=useState({});
  const [access,setAccess]=useState(null);
  useEffect(()=>{
    if(!token || role!=="admin") return;
    const controller=new AbortController();
    fetch(API+"/api/riders/stores",{signal:controller.signal,headers:{Authorization:"Bearer "+token}})
      .then(async r=>{
        if(r.status===401) return {expired:true};
        if(!r.ok) throw Error();
        const {stores}=await r.json();
        return {stores};
      }).catch(()=>({error:true})).then(data=>{
        if(!controller.signal.aborted)setAccess(data);
      });
    return ()=>controller.abort();
  },[token,role]);
  if(!token || !["admin","superadmin"].includes(role))return login;
  if(role==="superadmin")return adminTab("/super-admin",pathname)?<Panel panelLabel="Super Admin"/>:<Navigate replace to="/super-admin"/>;
  if(!access)return <p role="status">Checking assigned stores…</p>;
  if(access.expired)return login;
  if(access.error)return <p role="alert">Could not load stores. <button onClick={()=>window.location.reload()}>Retry</button></p>;
  const portals=assignedPortals(access.stores);
  if (!portals.length) return root==="/store-admin" && pathname===root
    ? <Panel panelLabel="Store Admin" stores={[]} /> : <Navigate replace to="/store-admin"/>;
  const current=portals.find(item=>item.path===root) || portals[0];
  const {path,label,type,stores}=current;
  if (!adminTab(path,pathname)) return <Navigate replace to={path}/>;
  const selected=stores.find(s=>s._id===selection[path]) || stores[0];
  const select=id=>setSelection(previous=>({...previous,[path]:id}));
  const switcher=<div className="ops-switch">
    <label>Working store
      <select value={selected._id} onChange={event=>select(event.target.value)}>
        {stores.map(s=><option key={s._id} value={s._id}>{s.branchName} / {s.branchCode}</option>)}
      </select>
    </label>
    {portals.filter(item=>item.path!==path).map(item=>
      <a className="st-btn" key={item.path} href={item.path}>{item.label} &rarr;</a>)}
  </div>;
  return <Panel key={path+selected._id} panelLabel={label} partner={type==="PARTNER"}
    franchise={type==="FRANCHISE"} stores={[selected]} switcher={switcher}/>;
}
