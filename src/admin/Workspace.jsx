import {useEffect,useState} from "react";
import {Navigate,useLocation} from "react-router-dom";
import {getToken,getUser} from "../utils/auth";
import {adminTab} from "./routes.mjs";
import API from "../services/api";

export default function Workspace({panel:Panel}) {
  const token=getToken(),role=getUser()?.role;
  const {pathname,search}=useLocation();
  const root="/"+pathname.split("/")[1];
  const login=<Navigate replace to={["/super-admin","/store-admin","/partner"].includes(root)?root+"/login":"/admin-login"} state={{from:pathname+search}}/>;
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
  const partners=access.stores.filter(s=>s.branchType==="PARTNER");
  const own=access.stores.filter(s=>s.branchType!=="PARTNER");
  const partner=!!partners.length && (!own.length || root==="/partner");
  const path=partner?"/partner":"/store-admin";
  if(!adminTab(path,pathname))return <Navigate replace to={path}/>;
  return <Panel key={path} panelLabel={partner?"Partner Admin":"Store Admin"} partner={partner}
    stores={partner?partners:own} alternate={own.length && partners.length ? (partner?"/store-admin":"/partner"):null}/>;
}
