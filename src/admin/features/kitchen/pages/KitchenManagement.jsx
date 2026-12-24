
import {useState, useEffect, useRef} from "react";
import {getToken} from "../../../../utils/auth";
import Icon from "../../../components/Icon";
import {getStoreOverview} from "../../stores/services/storeAdminApi";
import {kitchenRequest} from "../services/kitchenApi";
import "../styles/KitchenManagement.css";

const SERVICES = [
  ["RESTAURANT","Restaurant / Hotel / Dhaba"],
  ["SCHOOL_TIFFIN","School tiffin"],
  ["OFFICE_LUNCH","Office lunch"],
  ["BREAKFAST","Breakfast"],
  ["MEALS","Daily meals"],
  ["SALADS","Fresh salads"],
  ["JUICES","Fresh juices"]
];

function configuration(profile) {
  return {
    services: profile?.services || [],
    acceptsOneTimeOrders: profile?.acceptsOneTimeOrders ?? false,
    acceptsSubscriptions: profile?.acceptsSubscriptions ?? false,
    preparationMinutes: profile?.preparationMinutes ?? 30,
    dailyMealCapacity: profile?.dailyMealCapacity ?? 0,
    acceptingOrders: false,
    isActive: false,
    expectedVersion: profile ? profile.__v : null
  };
}

function KitchenSettings({store, onLogout}) {
  const [form,setForm] = useState(null);
  const [loading,setLoading] = useState(true);
  const [saving,setSaving] = useState(false);
  const [error,setError] = useState("");
  const [notice,setNotice] = useState("");
  const [conflict,setConflict] = useState(false);
  const [refresh,setRefresh] = useState(0);

  const mounted = useRef(false);
  const busy = useRef(false);

  useEffect(()=>{
    mounted.current = true;
    return ()=>{mounted.current = false;};
  },[]);

  const [kitchenScope, setKitchenScope] = useState([store._id, refresh, onLogout]);

  if (!Object.is(kitchenScope[0], store._id) || !Object.is(kitchenScope[1], refresh) || !Object.is(kitchenScope[2], onLogout)) {
    setKitchenScope([store._id, refresh, onLogout]);
    setLoading(true);
    setForm(null);
    setError("");
    setNotice("");
    setConflict(false);
  }

  useEffect(()=>{
    let cancelled = false;
    const token = getToken();



    kitchenRequest(store._id).then(data=>{
      if (!cancelled && getToken() === token) {
        setForm(configuration(data.profile));
      }
    }).catch(err=>{
      if (cancelled || getToken() !== token) return;
      if (err.status === 401) onLogout?.("Please sign in again.");
      else setError(err.message);
    }).finally(()=>{
      if (!cancelled && getToken() === token) setLoading(false);
    });

    return ()=>{cancelled = true;};
  },[store._id,refresh,onLogout]);

  function change(key,value) {
    setForm(previous=>({...previous,[key]:value}));
    setNotice("");
  }

  async function save(event) {
    event.preventDefault();

    if (busy.current || !form || conflict) return;

    const token = getToken();
    busy.current = true;
    setSaving(true);
    setError("");
    setNotice("");

    try {
      const data = await kitchenRequest(store._id,form);

      if (!mounted.current || getToken() !== token) return;

      setForm(configuration(data.profile));
      setNotice("Kitchen configuration saved successfully.");
    } catch(err) {
      if (!mounted.current || getToken() !== token) return;

      if (err.status === 401) {
        onLogout?.("Please sign in again.");
      } else {
        setError(err.message);
        if (err.status === 409) setConflict(true);
      }
    } finally {
      busy.current = false;
      if (mounted.current) setSaving(false);
    }
  }

  return <div className="km-content">

    <div className="km-hero">
      <div>
        <span className="km-eyebrow">FOOD SERVICES</span>
        <h2>{store.branchName}</h2>
        <p>{store.branchCode} · {store.branchType === "OWN"
          ? "Own Kitchen"
          : store.branchType === "PARTNER"
            ? "Partner Kitchen"
            : "Franchise Kitchen"}</p>
      </div>
      <span className="km-status">Setup mode</span>
    </div>

    <div className="km-stats">
      <article>
        <Icon name="kitchen"/>
        <span>Daily meal capacity</span>
        <strong>{form?.dailyMealCapacity ?? "—"}</strong>
      </article>
      <article>
        <Icon name="clock"/>
        <span>Preparation time</span>
        <strong>{form ? form.preparationMinutes + " min" : "—"}</strong>
      </article>
      <article>
        <Icon name="orders"/>
        <span>Configured services</span>
        <strong>{form?.services.length ?? "—"}</strong>
      </article>
      <article>
        <Icon name="security"/>
        <span>Kitchen activation</span>
        <strong>Disabled</strong>
      </article>
    </div>

    {error && <p role="alert" className="km-error">{error}</p>}
    {notice && <p role="status" className="km-notice">{notice}</p>}

    <div className="km-toolbar">
      <button type="button" disabled={loading || saving}
        onClick={()=>setRefresh(v=>v+1)}>
        <Icon name="refresh"/> Reload configuration
      </button>
    </div>

    {loading && <p role="status">Loading kitchen configuration...</p>}

    {!loading && form && <form onSubmit={save}>
      <fieldset disabled={saving || conflict} className="km-fields">

        <section className="km-panel">
          <h3>Kitchen services</h3>
          <p>Select services offered by this kitchen.</p>

          <div className="km-service-grid">
            {SERVICES.map(([id,label])=>
              <label key={id} className={
                "km-service" + (form.services.includes(id) ? " selected" : "")
              }>
                <input type="checkbox"
                  checked={form.services.includes(id)}
                  onChange={event=>change("services",
                    event.target.checked
                      ? [...form.services,id]
                      : form.services.filter(value=>value!==id)
                  )}/>
                <span>{label}</span>
              </label>
            )}
          </div>
        </section>

        <section className="km-panel">
          <h3>Capacity & preparation</h3>
          <div className="km-input-grid">
            <label>Daily meal capacity
              <input type="number" min="0" max="100000" step="1"
                required value={form.dailyMealCapacity}
                onChange={event=>change("dailyMealCapacity",
                  event.target.value === "" ? "" : Number(event.target.value)
                )}/>
            </label>

            <label>Preparation time (minutes)
              <input type="number" min="1" max="1440" step="1"
                required value={form.preparationMinutes}
                onChange={event=>change("preparationMinutes",
                  event.target.value === "" ? "" : Number(event.target.value)
                )}/>
            </label>
          </div>
        </section>

        <section className="km-panel">
          <h3>Order preferences</h3>
          <label className="km-option">
            <input type="checkbox"
              checked={form.acceptsOneTimeOrders}
              onChange={event=>change("acceptsOneTimeOrders",event.target.checked)}/>
            Allow one-time orders after activation
          </label>
          <label className="km-option">
            <input type="checkbox"
              checked={form.acceptsSubscriptions}
              onChange={event=>change("acceptsSubscriptions",event.target.checked)}/>
            Allow subscriptions after activation
          </label>
        </section>

        <div className="km-warning">
          Kitchen activation is locked until order capacity
          and fulfilment controls are ready.
        </div>

        <button className="km-primary" type="submit">
          {saving ? "Saving..." : "Save kitchen configuration"}
        </button>

      </fieldset>
    </form>}

    <section className="km-panel">
      <h3>Upcoming kitchen modules</h3>
      <div className="km-upcoming">
        {["Menu & portions","School tiffin calendar",
          "Subscription orders","Meal production & packing"].map(label=>
          <div key={label}>
            <span>{label}</span>
            <small>Not available yet</small>
          </div>
        )}
      </div>
    </section>

  </div>;
}

export default function KitchenManagement({
  stores,platformAdmin,onLogout
}) {
  const [directory,setDirectory] = useState([]);
  const [selected,setSelected] = useState("");
  const [search,setSearch] = useState("");
  const [query,setQuery] = useState("");
  const [page,setPage] = useState(1);
  const [pages,setPages] = useState(1);
  const [loading,setLoading] = useState(Boolean(platformAdmin));
  const [error,setError] = useState("");
  const [retry,setRetry] = useState(0);

  const [directoryScope, setDirectoryScope] = useState([platformAdmin, page, query, retry, onLogout]);

  if (!Object.is(directoryScope[0], platformAdmin) || !Object.is(directoryScope[1], page) || !Object.is(directoryScope[2], query) || !Object.is(directoryScope[3], retry) || !Object.is(directoryScope[4], onLogout)) {
    setDirectoryScope([platformAdmin, page, query, retry, onLogout]);
    if (platformAdmin) {
      setLoading(true);
      setError("");
      setDirectory([]);
      setSelected("");
    }
  }

  useEffect(()=>{
    if (!platformAdmin) return;

    let cancelled = false;
    const token = getToken();



    getStoreOverview({
      page,limit:25,status:"ACTIVE",search:query
    }).then(data=>{
      if (cancelled || getToken() !== token) return;
      setDirectory(data.stores);
      setPages(Math.max(1,data.pagination.totalPages));
    }).catch(err=>{
      if (cancelled || getToken() !== token) return;
      if (err.status === 401) onLogout?.("Please sign in again.");
      else setError(err.message);
    }).finally(()=>{
      if (!cancelled && getToken() === token) setLoading(false);
    });

    return ()=>{cancelled = true;};
  },[platformAdmin,page,query,retry,onLogout]);

  const store = platformAdmin
    ? directory.find(item=>item._id===selected)
    : stores?.[0];

  return <section className="km-page">
    <header className="km-heading">
      <div>
        <h1>Kitchen Management</h1>
        <p>Manage food services, kitchen capacity and order preferences.</p>
      </div>
      <Icon name="kitchen"/>
    </header>

    {platformAdmin && <section className="km-panel">
      <h3>Select a kitchen location</h3>

      <form className="km-search" onSubmit={event=>{
        event.preventDefault();
        setSelected("");
        setPage(1);
        setQuery(search.trim());
        setRetry(v=>v+1);
      }}>
        <input type="search" value={search} maxLength={100}
          placeholder="Search store name, code or city"
          aria-label="Search stores"
          onChange={event=>setSearch(event.target.value)}/>
        <button type="submit" disabled={loading}>Search</button>
      </form>

      {error && <p role="alert" className="km-error">{error}</p>}

      <select aria-label="Select kitchen store"
        disabled={loading} value={selected}
        onChange={event=>setSelected(event.target.value)}>
        <option value="">Select a store</option>
        {directory.map(item=>
          <option key={item._id} value={item._id}>
            {item.branchName} / {item.branchCode} ({item.branchType})
          </option>
        )}
      </select>

      <div className="km-pagination">
        <button disabled={loading || page<=1}
          onClick={()=>setPage(v=>v-1)}>Previous</button>
        <span>Page {page} of {pages}</span>
        <button disabled={loading || page>=pages}
          onClick={()=>setPage(v=>v+1)}>Next</button>
      </div>

      {loading && <p role="status">Loading stores...</p>}
    </section>}

    {store
      ? <KitchenSettings key={store._id} store={store} onLogout={onLogout}/>
      : <p className="km-empty">Select a store to configure its kitchen.</p>
    }
  </section>;
}
