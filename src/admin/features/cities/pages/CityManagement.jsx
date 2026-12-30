
import {useEffect,useState,useRef} from "react";
import {cityRequest} from "../services/cityApi";
import "../styles/CityManagement.css";

const empty={
  cityName:"",
  cityCode:"",
  district:"",
  state:"Jharkhand"
};

export default function CityManagement({onLogout}){
  const [cities,setCities]=useState([]);
  const [details,setDetails]=useState({});
  const [unassigned,setUnassigned]=useState([]);
  const [selected,setSelected]=useState("");
  const [form,setForm]=useState(empty);
  const [showForm,setShowForm]=useState(false);
  const [managerId,setManagerId]=useState("");
  const [branchId,setBranchId]=useState("");
  const [busy,setBusy]=useState(true);
  const [error,setError]=useState("");
  const [notice,setNotice]=useState("");
  const mounted=useRef(false);
  const locked=useRef(false);

  function handleError(e){
    if(!mounted.current)return;
    if(e.status===401){
      onLogout("Your session has expired.");
      return;
    }
    setError(e.message);
  }

  async function load(){
    const [data,branches]=await Promise.all([
      cityRequest(),
      cityRequest("/branches/unassigned")
    ]);

    const records=await Promise.all(
      data.cities.map(async city=>{
        const [m,b]=await Promise.all([
          cityRequest("/"+city._id+"/managers"),
          cityRequest("/"+city._id+"/branches")
        ]);

        return [city._id,{
          managers:m.managers,
          branches:b.branches
        }];
      })
    );

    if(!mounted.current)return;

    setCities(data.cities);
    setDetails(Object.fromEntries(records));
    setUnassigned(branches.branches);
    setSelected(previous=>
      data.cities.some(c=>c._id===previous)
        ?previous
        :data.cities[0]?._id||""
    );
  }

  useEffect(()=>{
    mounted.current=true;
    load().catch(handleError).finally(()=>{
      if(mounted.current)setBusy(false);
    });
    return ()=>{mounted.current=false;};
  },[]);

  async function execute(action,message){
    if(locked.current||busy)return;

    locked.current=true;
    setBusy(true);
    setError("");
    setNotice("");

    try{
      await action();

      if(!mounted.current)return;
      setNotice(message);

      try{
        await load();
      }catch(e){
        handleError(e);
        setNotice(message+" Refresh to verify latest status.");
      }
    }catch(e){
      handleError(e);
    }finally{
      locked.current=false;
      if(mounted.current)setBusy(false);
    }
  }

  function changeStatus(path,status,label){
    if(!window.confirm(label+"?"))return;

    execute(
      ()=>cityRequest(path,"PATCH",{status}),
      "Status updated."
    );
  }

  const city=cities.find(c=>c._id===selected);
  const current=details[selected]||{
    managers:[],branches:[]
  };

  const normalize=value=>
    String(value||"").trim().replace(/\\s+/g," ").toLowerCase();

  const availableBranches=unassigned.filter(b=>
    city&&["city","district","state"].every(key=>
      normalize(b.address?.[key])===
      normalize(key==="city"?city.cityName:city[key])
    )
  );

  return <section className="cm-page">
    <header className="cm-heading">
      <div>
        <small>BUSINESS MANAGEMENT</small>
        <h1>City Management</h1>
        <p>Manage cities, operations managers and branches.</p>
      </div>
      <button disabled={busy}
        onClick={()=>setShowForm(v=>!v)}>
        {showForm?"Close form":"+ Add city"}
      </button>
    </header>

    {error&&<p role="alert" className="cm-error">{error}</p>}
    {notice&&<p role="status" className="cm-notice">{notice}</p>}

    <div className="cm-stats">
      {[
        ["Total cities",cities.length],
        ["Active",cities.filter(c=>c.status==="ACTIVE").length],
        ["Planned",cities.filter(c=>c.status==="PLANNED").length],
        ["Suspended",cities.filter(c=>c.status==="SUSPENDED").length]
      ].map(([label,value])=>
        <article key={label}>
          <small>{label}</small>
          <strong>{value}</strong>
        </article>
      )}
    </div>

    {showForm&&<form className="cm-card cm-form"
      onSubmit={e=>{
        e.preventDefault();
        execute(async()=>{
          await cityRequest("","POST",form);
          setForm(empty);
          setShowForm(false);
        },"City created as planned.");
      }}>
      {Object.entries({
        cityName:"City name",
        cityCode:"City code",
        district:"District",
        state:"State"
      }).map(([key,label])=>
        <label key={key}>{label}
          <input required minLength={2}
            maxLength={key==="cityCode"?40:80}
            pattern={key==="cityCode"?"[A-Za-z0-9_\\-]+":undefined}
            value={form[key]}
            onChange={e=>setForm(p=>({
              ...p,[key]:e.target.value
            }))}/>
        </label>
      )}
      <button disabled={busy}>Create city</button>
    </form>}

    <div className="cm-toolbar">
      <h2>Operational network</h2>
      <button disabled={busy}
        onClick={()=>execute(async()=>{},"Data refreshed.")}>
        Refresh
      </button>
    </div>

    {busy&&<p role="status">Loading or updating city records...</p>}

    {!busy&&!cities.length&&!error&&
      <p>No cities registered. Create your first city.</p>}

    <div className="cm-cities">
      {cities.map(c=>
        <button key={c._id}
          disabled={busy}
          className={"cm-city "+(selected===c._id?"cm-selected":"")}
          onClick={()=>{
            setSelected(c._id);
            setManagerId("");
            setBranchId("");
          }}>
          <strong>{c.cityName}</strong>
          <small>{c.district}, {c.state}</small>
          <span className={"cm-status cm-"+c.status.toLowerCase()}>
            {c.status}
          </span>
          <small>{details[c._id]?.branches.length||0} branches</small>
        </button>
      )}
    </div>

    {city&&<>
      <section className="cm-card">
        <div className="cm-toolbar">
          <div>
            <h2>{city.cityName}</h2>
            <small>{city.cityCode} · {city.status}</small>
          </div>
          <button disabled={busy}
            className={city.status==="ACTIVE"?"cm-danger":""}
            onClick={()=>changeStatus(
              "/"+city._id+"/status",
              city.status==="ACTIVE"?"SUSPENDED":"ACTIVE",
              city.status==="ACTIVE"
                ?"Suspend city and its managers"
                :"Activate city"
            )}>
            {city.status==="ACTIVE"?"Suspend city":"Activate city"}
          </button>
        </div>

        <div className="cm-stats">
          {["OWN","FRANCHISE","PARTNER"].map(type=>
            <article key={type}>
              <small>{type==="OWN"?"Company stores":type}</small>
              <strong>{current.branches.filter(
                b=>b.branchType===type
              ).length}</strong>
            </article>
          )}
        </div>
      </section>

      <section className="cm-card">
        <h2>Operations Managers</h2>
        <p>Assign an existing admin account with Authenticator.</p>

        <form className="cm-inline" onSubmit={e=>{
          e.preventDefault();
          if(!window.confirm(
            "Convert this employee to city-managed access and revoke existing admin sessions?"
          ))return;

          execute(async()=>{
            await cityRequest(
              "/"+selected+"/managers","POST",
              {userId:managerId.trim()}
            );
            setManagerId("");
          },"Manager assigned. Activation pending.");
        }}>
          <input aria-label="Employee ID"
            placeholder="Existing employee ID"
            required pattern="[a-fA-F0-9]{24}"
            value={managerId}
            onChange={e=>setManagerId(e.target.value)}/>
          <button disabled={busy||city.status==="SUSPENDED"}>
            Assign manager
          </button>
        </form>

        {!current.managers.length&&<p>No managers assigned.</p>}

        {current.managers.map(m=>
          <div className="cm-record" key={m._id}>
            <div>
              <strong>{m.userId?.name||"Unavailable account"}</strong>
              <small>{m.userId?.phone||""} · {m.status}</small>
            </div>
            <button disabled={busy||(
              m.status!=="ACTIVE"&&(
                city.status!=="ACTIVE"||!m.userId?.isActive
              )
            )}
              className={m.status==="ACTIVE"?"cm-danger":""}
              onClick={()=>changeStatus(
                "/"+selected+"/managers/"+m._id+"/status",
                m.status==="ACTIVE"?"SUSPENDED":"ACTIVE",
                m.status==="ACTIVE"
                  ?"Suspend manager and revoke sessions"
                  :"Activate manager"
              )}>
              {m.status==="ACTIVE"?"Suspend":"Activate"}
            </button>
          </div>
        )}
      </section>

      <section className="cm-card">
        <h2>Stores &amp; Branches</h2>
        <form className="cm-inline" onSubmit={e=>{
          e.preventDefault();

          if(!window.confirm("Assign branch permanently to this city?"))return;

          execute(async()=>{
            await cityRequest(
              "/"+selected+"/branches/"+branchId,"PATCH"
            );
            setBranchId("");
          },"Branch assigned.");
        }}>
          <select aria-label="Unassigned branch"
            required value={branchId}
            onChange={e=>setBranchId(e.target.value)}>
            <option value="">Select matching unassigned branch</option>
            {availableBranches.map(b=>
              <option key={b._id} value={b._id}>
                {b.branchName} · {b.branchCode}
              </option>
            )}
          </select>
          <button disabled={busy||!branchId||
            city.status==="SUSPENDED"}>
            Assign branch
          </button>
        </form>

        {!availableBranches.length&&
          <p>No unassigned branches with matching city, district and state.</p>}

        {current.branches.map(b=>
          <div className="cm-record" key={b._id}>
            <div>
              <strong>{b.branchName}</strong>
              <small>{b.branchCode} · {b.branchType}</small>
            </div>
            <span>{b.isActive?"Active":"Inactive"}</span>
          </div>
        )}
      </section>
    </>}
  </section>;
}
