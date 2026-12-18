import { useEffect } from "react";
import { Link } from "react-router-dom";
import Icon from "./Icon";

export default function AdminLayout({ canAddProducts = false, menuItems, activeTab, sidebarOpen, currentUser, onChangeTab, onLogout, onOpenSidebar, onCloseSidebar, children }) {
  useEffect(() => {
    if (!sidebarOpen) return;
    const close = e => { if (e.key === "Escape") onCloseSidebar(); };
    window.addEventListener("keydown", close);
    return () => window.removeEventListener("keydown", close);
  }, [sidebarOpen, onCloseSidebar]);

  return <div className="admin-layout studio">
    {sidebarOpen && <button className="st-shade" aria-label="Close menu" onClick={onCloseSidebar}/>}
    <aside className={"st-rail" + (sidebarOpen ? " open" : "")} id="admin-nav">
      <button className="st-logo" onClick={()=>onChangeTab("dashboard")}><img src="/organigo-final.png" alt="ORGANIGO"/></button>
      <nav aria-label="Store management">
        {menuItems.map(({id,label,group})=><div key={id}>
          {group && <small>{group}</small>}
          <button aria-current={activeTab===id || (id==="inventory" && activeTab==="add")?"page":undefined} onClick={()=>onChangeTab(id)}><Icon name={id}/>{label}</button>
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
        <button className="st-toggle" onClick={onOpenSidebar} aria-label="Open menu" aria-controls="admin-nav"><Icon name="menu"/></button>
        <div className="st-crumb"><Icon name="store"/>{currentUser.panelLabel} <span>/</span></div>
        <strong>{menuItems.find(x=>x.id===activeTab)?.label || "Add product"}</strong>
        <Link aria-label="View store" to="/" target="_blank" rel="noopener">View store <Icon name="external"/></Link>
        {canAddProducts && activeTab!=="add" && activeTab!=="inventory" && <button className="st-primary" onClick={()=>onChangeTab("add")}><Icon name="plus"/>Add product</button>}
      </header>
      <main key={activeTab} className="st-page">{children}</main>
      <footer className="st-footer"><span>© {new Date().getFullYear()} ORGANIGO</span>
        <Link target="_blank" rel="noopener" to="/about/help">Help centre</Link>
        <Link target="_blank" rel="noopener" to="/about/refund">Refund policy</Link>
        <Link target="_blank" rel="noopener" to="/about/privacy">Privacy</Link>
      </footer>
    </div>
  </div>;
}
