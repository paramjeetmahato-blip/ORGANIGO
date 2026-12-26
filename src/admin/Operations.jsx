import Icon from "./components/Icon";
import "../styles/admin/storeDesk.css";
import {useEffect,useState,lazy,Suspense} from "react";
import {money,paymentState} from "./utils/store";
import {summarizeOrders} from "./utils/orderSummary.mjs";
import {workspaceAccess} from "./utils/workspaceAccess.mjs";
import {managementModeLabel} from "./utils/storeManagement.mjs";
import API from "../services/api";
import {getToken} from "../utils/auth";
import "../styles/admin/operations.css";

const BusinessAnalytics = lazy(
  () => import("./components/BusinessAnalytics")
);

import {dispatchRows} from "./utils/dispatchQueue.mjs";

export default function Operations({
  orders = [],
  stores = [],
  partner,
  franchise,
  onChangeTab,
  loading,
  error,
  refresh,
  permissions = []
}) {
  const store = stores[0];
  const id = store?._id;
  const access = workspaceAccess(permissions);
  const stockAllowed = access.stockOverview;

  const [stockResult,setStockResult] = useState(null);
  const [tick,reload] = useState(0);


  const stockKey = id + ":" + tick;

  const currentStock =
    stockAllowed && stockResult?.key === stockKey
      ? stockResult
      : null;

  const info = currentStock?.data;
  const failed = currentStock?.error;

  useEffect(()=>{
    if (!id || !stockAllowed) return;

    const controller = new AbortController();

    fetch(
      API + "/api/commerce/" +
      encodeURIComponent(id) + "/rates/overview",
      {
        signal:controller.signal,
        headers:{
          Authorization:"Bearer " + getToken()
        }
      }
    ).then(async response=>{
      if (!response.ok) throw Error();

      const data = await response.json();

      if (!controller.signal.aborted) {
        setStockResult({
          key:stockKey,
          data
        });
      }
    }).catch(()=>{
      if (!controller.signal.aborted) {
        setStockResult({
          key:stockKey,
          error:true
        });
      }
    });

    return ()=>controller.abort();
  },[id,stockKey,stockAllowed]);

  if (!store) {
    return <p role="status">
      Ask your Super Admin to assign an active store.
    </p>;
  }

  const visibleOrders = access.orders ? orders : [];

  const open = dispatchRows(visibleOrders,store);

  const {todayOrders,todaySales} =
    summarizeOrders(visibleOrders);

  const sum = state => money(
    visibleOrders.filter(
      order => paymentState(order) === state
    ).reduce(
      (total,order)=>total+Number(order.total||0),0
    )
  );

  const stats = [];

  if (access.orders) {
    stats.push(
      ["Orders today",todayOrders,"orders"],
      ["Awaiting confirmation",open.filter(
        order=>order.status==="Order Placed"
      ).length,"dispatch"],
      ["Ready for pickup",open.filter(
        order=>order.status==="Packed"
      ).length,"dispatch"]
    );
  }

  if (access.orders && access.packing) {
    stats.push([
      "Pending packing",
      open.filter(
        order=>order.status==="Confirmed"
      ).length,
      "packing"
    ]);
  }

  if (access.orders && access.sales) {
    stats.push([
      "Delivered sales today",
      money(todaySales),
      "sales"
    ]);
  }

  if (access.orders && access.accounts) {
    stats.push(
      ["COD collected",sum("Collected"),"accounts"],
      ["COD due",sum("Due"),"accounts"]
    );
  }

  function update() {
    reload(value=>value+1);

    if (access.orders) refresh();
  }

  const type = partner
    ? "partner"
    : franchise ? "franchise" : "store";

  const today = new Date().toLocaleDateString("en-IN", {
    timeZone:"Asia/Kolkata",weekday:"short",day:"numeric",month:"short",year:"numeric"
  });

  return <section className={"ops desk "+type}>
    <header className="desk-banner">
      <div className="desk-emblem"><Icon name="store"/></div>
      <div>
        <small>{store.branchCode} · {managementModeLabel(store.managementMode)}</small>
        <h1>{store.branchName}</h1>
        {info && <p>{[info.address?.city,info.address?.state].filter(Boolean).join(", ")}</p>}
      </div>
      <div className="desk-date">
        <span>{today} · IST</span>
        {info && <b className={info.enabled?"online":"offline"}>
          {info.enabled ? "Marketplace on · "+info.radius+" km" : "Marketplace off · Contact Super Admin"}
        </b>}
      </div>
    </header>

    <div className="st-head">
      <h2>Daily overview</h2>

      <button
        className="st-btn"
        onClick={update}
        disabled={access.orders && loading}
      >
        <Icon name="refresh"/> Refresh
      </button>
    </div>

    {access.orders && (error || loading)
      ? <p role="status">
          {error || "Loading orders..."}
        </p>
      : !!stats.length && <>
          <div className="ops-stats">
            {stats.map(([label,value,tab])=>
              <button
                key={label}
                onClick={()=>onChangeTab(tab)}
              >
                <span>{label}</span>
                <i><Icon name={({"Orders today":"orders","Awaiting confirmation":"clock","Ready for pickup":"delivery","Pending packing":"packing","Delivered sales today":"sales"})[label]||"rupee"}/></i>
                <strong>{value}</strong>
              </button>
            )}
          </div>

          <small>
            Today follows India time.
            Totals are based on loaded orders.
          </small>
        </>
    }


    {stockAllowed && <div className="ops-panels">
      <article>
        <h2>Stock alerts</h2>

        {failed
          ? <p role="alert">
              Stock unavailable. Use Refresh to retry.
            </p>
          : !info
            ? <p>Checking stock...</p>
            : <>
                <p>
                  {info.inventory.total} listings
                  {" · "}{info.inventory.low} low
                  {" · "}{info.inventory.empty} out of stock
                </p>

                {info.alerts.map(row=>
                  <div className="ops-line" key={row._id}>
                    <div>
                      <b>{row.name}</b>
                      <small>{row.unit}</small>
                    </div>

                    <span>
                      {row.quantityOnHand
                        ? row.quantityOnHand+" left"
                        : "Sold out"}
                    </span>
                  </div>
                )}

                {info.inventory.total > 0 && !info.inventory.low && !info.inventory.empty &&
                  <p className="desk-ok">No low-stock or sold-out items.</p>}
                {!info.inventory.total &&
                  <p>No active inventory listings.</p>}

                <button
                  className="st-link"
                  onClick={()=>onChangeTab("inventory")}
                >
                  Update stock &rarr;
                </button>
              </>
        }
      </article>
    </div>}
    {access.orders && (
      <Suspense fallback={
        <div className="st-panel" role="status">
          Loading store analytics...
        </div>
      }>
        <BusinessAnalytics
          orders={visibleOrders}
          loading={loading}
          error={error}
          showSales={access.sales}
          showPayments={access.accounts}
          showStores={false}
        />
      </Suspense>
    )}

  </section>;
}
