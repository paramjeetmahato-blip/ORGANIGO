import {showOperations} from "./utils/workspaceAccess.mjs";
import {useEffect,useState} from "react";
import AdminSessionGuard from "./features/security/components/AdminSessionGuard";
import {Navigate,useLocation} from "react-router-dom";
import {getToken,getUser,clearSession} from "../utils/auth";
import {adminTab,assignedPortals} from "./routes.mjs";
import API from "../services/api";
import {canAccessTab} from "./utils/employeePermissions.mjs";
import {managementModeLabel} from "./utils/storeManagement.mjs";

export default function Workspace({panel:Panel}) {
  const token=getToken(),role=getUser()?.role;
  const {pathname,search}=useLocation();
  const root="/"+pathname.split("/")[1];
  const login=<Navigate replace to={["/super-admin","/store-admin","/franchise","/partner"].includes(root)?root+"/login":"/admin-login"} state={{from:pathname+search}}/>;
  const [selection,setSelection]=useState({});
  const [access,setAccess]=useState(null);

  const [superAdminSession,setSuperAdminSession]=useState(null);

  const [sessionScope, setSessionScope] = useState([token, role]);

  if (!Object.is(sessionScope[0], token) || !Object.is(sessionScope[1], role)) {
    setSessionScope([token, role]);
    setSuperAdminSession(null);
    setAccess(null);
    setSelection({});
  }

  useEffect(()=>{
    if(!token || role!=="superadmin") return;

    const controller=new AbortController();



    fetch(API+"/api/auth/admin-session",{
      signal:controller.signal,
      cache:"no-store",
      headers:{
        Authorization:"Bearer "+token
      }
    })
      .then(async response=>{
        if(controller.signal.aborted || getToken()!==token) return;

        if(response.status===401 || response.status===403){
          clearSession();
          setSuperAdminSession({token,expired:true});
          return;
        }

        if(!response.ok) throw new Error("Session check failed");

        const data=await response.json();

        if(controller.signal.aborted || getToken()!==token) return;

        if(data.success!==true || data.active!==true){
          throw new Error("Session not verified");
        }

        setSuperAdminSession({token,active:true});
      })
      .catch(()=>{
        if(!controller.signal.aborted && getToken()===token){
          setSuperAdminSession({token,error:true});
        }
      });

    return ()=>controller.abort();
  },[token,role]);

  useEffect(()=>{
    if(!token || role!=="admin") return;
    const controller=new AbortController();
    fetch(API+"/api/employee-access/me",{signal:controller.signal,headers:{Authorization:"Bearer "+token}})
      .then(async r=>{
        if(r.status===401) return {expired:true};
        if(!r.ok) throw Error();
        const {stores}=await r.json();
        return {stores};
      }).catch(()=>({error:true})).then(data=>{
        if(!controller.signal.aborted && getToken()===token)setAccess(data);
      });
    return ()=>controller.abort();
  },[token,role]);
  if(!token || !["admin","superadmin"].includes(role))return login;
  if(role==="superadmin"){
    if(!superAdminSession || superAdminSession.token!==token){
      return <p role="status">Verifying secure session…</p>;
    }

    if(superAdminSession.expired){
      return <Navigate replace to="/super-admin/login"/>;
    }

    if(superAdminSession.error){
      return (
        <p role="alert">
          Unable to verify secure session.{" "}
          <button onClick={()=>window.location.reload()}>
            Retry
          </button>
        </p>
      );
    }

    if(!superAdminSession.active){
      return <p role="status">Verifying secure session…</p>;
    }

    return adminTab("/super-admin",pathname)
      ? (
          <AdminSessionGuard key={token} token={token}>
            <Panel panelLabel="Super Admin"/>
          </AdminSessionGuard>
        )
      : <Navigate replace to="/super-admin"/>;
  }
  if(!access)return <p role="status">Checking assigned stores…</p>;
  if(access.expired)return login;
  if(access.error)return <p role="alert">Could not load stores. <button onClick={()=>window.location.reload()}>Retry</button></p>;
  const portals=assignedPortals(access.stores);
  if (!portals.length) return (
    <section style={{padding:32,textAlign:"center"}}>
      <h2>No active store access</h2>
      <p>Contact your administrator to review your assigned stores and permissions.</p>
      <a href="/store-admin/login">Return to login</a>
    </section>
  );
  const current=portals.find(item=>item.path===root) || portals[0];
  const {path,label,type,stores}=current;
  if (!adminTab(path,pathname)) return <Navigate replace to={path}/>;
  const selected=stores.find(s=>s._id===selection[path]) || stores[0];
  const permissions = selected.permissions || [];

  const tab = adminTab(path,pathname);
  if (!canAccessTab(tab, permissions) ||
      (["dispatch","tracking"].includes(tab) && !showOperations(selected.managementMode,permissions))) {
    return <Navigate replace to={path}/>;
  }

  const select=id=>setSelection(previous=>({...previous,[path]:id}));
  const cities=[...new Set(stores.map(s=>s.city || ""))];
  const local=type==="OWN" ? stores.filter(s=>(s.city||"")===(selected.city||"")):stores;
  const switcher=<div className="ops-switch">
    {type==="OWN" && <>
      <div className="ops-scope-title"><strong>ORGANIGO Operations</strong><small>Business &amp; Daily Operations Management</small></div>
      <label>City<select value={selected.city||""} disabled={cities.length<2} onChange={e=>select(stores.find(s=>(s.city||"")===e.target.value)._id)}>
        {cities.map(city=><option key={city} value={city}>{city||"City not listed"}</option>)}
      </select></label>
    </>}
    <label>Working store
      <select value={selected._id} onChange={event=>select(event.target.value)}>
        {local.map(s=><option key={s._id} value={s._id}>{s.branchName} / {s.branchCode}</option>)}
      </select>
    </label>
    <span className="ops-management-mode">
      {managementModeLabel(selected.managementMode)}
    </span>
    {portals.filter(item=>item.path!==path).map(item=>
      <a className="st-btn" key={item.path} href={item.path}>{item.label} &rarr;</a>)}
  </div>;
  return <AdminSessionGuard key={token} token={token} role="admin" loginPath={path+"/login"}>
    <Panel key={path+selected._id} panelLabel={label} partner={type==="PARTNER"}
    franchise={type==="FRANCHISE"} stores={[selected]} switcher={switcher}
    permissions={permissions}
    employeeRole={selected.employeeRole}/>
    </AdminSessionGuard>;
}
