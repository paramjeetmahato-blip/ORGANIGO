import {operationsGroups} from "../utils/operationsMenu.mjs";
import "../../styles/admin/OperationsScope.css";
import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import Icon from "./Icon";
import NotificationCentre from "../../components/notifications/NotificationCentre";

export default function AdminLayout({ canAddProducts = false, menuItems, activeTab, sidebarOpen, currentUser, onChangeTab, onLogout, onOpenSidebar, onCloseSidebar, children }) {
  const [compact, setCompact] = useState(false);
  const [query, setQuery] = useState("");
  const [folds,setFolds] = useState({});
  const owner = currentUser.role === "superadmin";
  const ops=currentUser.operations===true && currentUser.role==="admin";
  const groups = ops?operationsGroups(menuItems):[];
  if (owner) for (const item of menuItems) {
    if (item.group) groups.push({title:item.group,items:[]});
    groups.at(-1).items.push(item);
  }
  const search = query.trim().toLowerCase();
  const matches = groups.map(g=>({...g,items:g.items.filter(item=>
    (g.title+" "+item.label).toLowerCase().includes(search))})).filter(g=>g.items.length);

  const visibleItems = menuItems.filter(item =>
    item.label.toLowerCase().includes(query.trim().toLowerCase())
  );

  function selectPage(id) {
    const group=groups.find(g=>g.items.some(item=>item.id===id));
    if(group) setFolds(prev=>({...prev,[group.title]:true}));
    setQuery("");
    onChangeTab(id);
    onCloseSidebar();
  }

  useEffect(() => {
    if (!sidebarOpen) return;
    const close = e => { if (e.key === "Escape") onCloseSidebar(); };
    window.addEventListener("keydown", close);
    return () => window.removeEventListener("keydown", close);
  }, [sidebarOpen, onCloseSidebar]);

  return <div className={"admin-layout studio" + (owner ? " company-control" : "") + (compact ? " st-compact" : "")}>
    {sidebarOpen && <button className="st-shade" aria-label="Close menu" onClick={onCloseSidebar}/>}
    <aside className={"st-rail" + (sidebarOpen ? " open" : "")} id="admin-nav">
      <button className="st-logo" onClick={()=>onChangeTab("dashboard")}><img src="/organigo-final.png" alt="ORGANIGO"/></button>
      <div className="st-nav-tools">
      <label className="st-nav-search">
        <Icon name="search"/>
        <input
          aria-label="Search available pages"
          placeholder="Search pages..."
          value={query}
          onChange={e => setQuery(e.target.value)}
        />
      </label>
      <button
        className="st-collapse"
        type="button"
        aria-label={compact ? "Expand sidebar" : "Collapse sidebar"}
        aria-pressed={compact}
        onClick={() => {
          setQuery("");
          setCompact(value => !value);
        }}
      >
        <Icon name="menu"/>
      </button>
      <button
        className="st-mobile-close"
        type="button"
        aria-label="Close navigation"
        onClick={onCloseSidebar}
      >
        <Icon name="close"/>
      </button>
    </div>

    <nav aria-label="Administration navigation">
      {!((owner||ops)?matches:visibleItems).length && <p className="st-search-empty">No matching pages</p>}
      {owner || ops ? matches.map(({title,items},index)=>{
        const current=items.some(item=>item.id===activeTab || (activeTab==="add" && item.id==="inventory"));
        const expanded=!!search || (folds[title] ?? (current || title==="Workspace" || title==="Overview"));
        return <div className="owner-group" key={title}>
          <button className="owner-fold" type="button" aria-expanded={expanded} aria-controls={"owner-group-"+index}
            disabled={!!search} onClick={()=>setFolds(prev=>({...prev,[title]:!expanded}))}>
            <span>{title}</span><Icon name="arrow"/>
          </button>
          <div className="owner-links" id={"owner-group-"+index} data-open={expanded}>
            {items.map(({id,label})=><button key={id} aria-current={activeTab===id?"page":undefined}
              title={label} aria-label={label} onClick={()=>selectPage(id)}><Icon name={id}/><span>{label}</span></button>)}
          </div>
        </div>;
      }) : visibleItems.map(({id,label,group})=><div key={id}>
          {group && <small>{group}</small>}
          <button aria-current={activeTab===id || (id==="inventory" && activeTab==="add")?"page":undefined} title={label} aria-label={label} onClick={()=>selectPage(id)}><Icon name={id}/><span>{label}</span></button>
        </div>)}
      </nav>
      <div className="st-account">
        <div><b>{currentUser.name?.[0]?.toUpperCase() || "A"}</b><div><strong>{currentUser.name}</strong><span>{currentUser.role === "superadmin"
    ? currentUser.panelLabel
    : currentUser.employeeRole}</span></div></div>
        <button onClick={onLogout}><Icon name="logout"/>Log out</button>
      </div>
    </aside>
    <div className="st-body" inert={sidebarOpen || undefined}>
      <header className="st-bar">
        <button className="st-toggle" onClick={onOpenSidebar} aria-label="Open menu" aria-controls="admin-nav" aria-expanded={sidebarOpen}><Icon name="menu"/></button>
        <div className="st-crumb"><Icon name="store"/>{owner ? "Company Control Centre" : currentUser.panelLabel} <span>/</span></div>
        <strong>{menuItems.find(x=>x.id===activeTab)?.label || "Add product"}</strong>
        <NotificationCentre/>
        {owner
    ? <button className="sa-security-link"
        onClick={()=>onChangeTab("security")}>
        <Icon name="security"/>
        <span>Security Centre</span>
      </button>
    : <Link aria-label="View store" to="/" target="_blank"
        rel="noopener">View store <Icon name="external"/></Link>
  }
        {canAddProducts && activeTab!=="add" && activeTab!=="inventory" && <button className="st-primary" onClick={()=>onChangeTab("add")}><Icon name="plus"/>Add product</button>}
      </header>
      <main key={activeTab} className="st-page">{children}</main>
      <footer className="st-footer"><span>© {new Date().getFullYear()} ORGANIGO</span>
        {!owner && <Link target="_blank" rel="noopener" to="/about/help">Help centre</Link>}
        {!owner && <Link target="_blank" rel="noopener" to="/about/refund">Refund policy</Link>}
        {!owner && <Link target="_blank" rel="noopener" to="/about/privacy">Privacy</Link>}
      </footer>
    </div>
  </div>;
}
