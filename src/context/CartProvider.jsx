import { withQuantity } from "../utils/packQuote.mjs";
import { catalogHeaders } from "../utils/deliveryZones";
import { useEffect, useState, useRef } from "react";
import API from "../services/api";
import { catalogEvent, catalogKey } from "../utils/storeCatalog";
import { getToken, getUser } from "../utils/auth";

import { CartContext } from "./CartContext";
import {
  cartIdentity,
  cartProductId,
  cartPayload
} from "../utils/cartIdentity.mjs";

// =====================================
// GET CURRENT CUSTOMER CART KEY
// =====================================

const getCartKey = () => {
  try {
    const user = getUser();

    if (!user) {
      return "organigoCart_guest";
    }

    const userId = user._id || user.id || user.phone;

    if (!userId) {
      return "organigoCart_guest";
    }

    return `organigoCart_${String(userId)}`;
  } catch {
    return "organigoCart_guest";
  }
};

// =====================================
// LOAD CUSTOMER CART
// =====================================

const loadCart = (key) => {
  try {
    return JSON.parse(localStorage.getItem(key) || "[]");
  } catch {
    return [];
  }
};

async function validateCartItems(items) {
  const idOf = item =>
    cartProductId(item);

  const ids = [...new Set(items.map(idOf))]
    .filter(id => /^[a-f0-9]{24}$/.test(id));

  if (!ids.length) return [];

  const existing = new Set();

  for (let i = 0; i < ids.length; i += 100) {
    const batch = ids.slice(i, i + 100);

    const response = await fetch(API + "/api/commerce/cart/validate", {
      method: "POST",
      headers: {"Content-Type": "application/json"},
      body: JSON.stringify({productIds: batch}),
      signal: AbortSignal.timeout(18000)
    });

    if (!response.ok) throw new Error("Cart validation unavailable.");

    const data = await response.json();

    if (!Array.isArray(data.existingIds) ||
        !data.existingIds.every(id => batch.includes(id))) {
      throw new Error("Invalid cart validation response.");
    }

    data.existingIds.forEach(id => existing.add(id));
  }

  return items.filter(item => existing.has(idOf(item)));
}

export function CartProvider({ children }) {
  const [cartItems, display] = useState([]);
  const [sync,setSync]=useState({busy:true});
  const queue=useRef(Promise.resolve());
  const active=useRef(null);

  useEffect(()=>{
    function connect(){
      const key=getCartKey();
      const token=getUser()?.role==="customer"?getToken():null;
      const previous=active.current;
      // A rotating access token is not a new customer. Preserve the queue,
      // confirmed rows, and pending optimistic changes for this identity.
      if (token && previous?.token && previous.key === key && key !== "organigoCart_guest") {
        previous.token=token;
        if (previous.pending) previous.refreshPending=true;
        else previous.run();
        return;
      }
      previous?.cancelBatch?.();
      const state={key,token,items:token?[]:loadCart(key),pending:0};
      // V146_OPTIMISTIC_CART
      state.optimisticChanges = [];
      active.current=state;
      display(state.items);
      // V146_RELIABLE_SYNC
      state.refreshPending=false;

      const valid=()=>
        active.current===state &&
        key===getCartKey() &&
        state.token===(getUser()?.role==="customer"?getToken():null);
      const request=async body=>{
        const response=await fetch(API+"/api/commerce/cart",{
          method:body?"PUT":"GET",headers:{...catalogHeaders(),Authorization:"Bearer "+state.token,"Content-Type":"application/json"},
          body:body?JSON.stringify(body):undefined,signal:AbortSignal.timeout(18000)
        });
        const result=await response.json();
        if (!response.ok || !Array.isArray(result?.items)) {
          throw Object.assign(new Error("Cart sync failed."), {status: response.status});
        }
        return result;
      };
      function displayOptimistic() {
        if (!valid()) return;

        const items = state.optimisticChanges.reduce(
          (current, entry) => entry.change(current),
          state.items
        );

        display(items);
      }

      const update=data=>{
        state.items=data.items.map(item=>({
    ...item,
    productId:cartProductId(item),
    id:cartIdentity(item)
  }));
        state.version=data.version;
        state.scope=data.scope;
        displayOptimistic();
      };
      function publish(){
        if(valid()) setSync({busy:state.pending>0,error:state.error,version:state.version,scope:state.scope});
      }
      // V146_SMART_BATCH
      state.runImmediate=(change,afterOrder=false,review=false)=>{
        const entry = change ? {change} : null;

        if (entry) {
          state.optimisticChanges.push(entry);
        }

        state.pending++;
        publish();
        displayOptimistic();

        const settle = () => {
          if (!entry) return;

          state.optimisticChanges =
            state.optimisticChanges.filter(
              item => item !== entry
            );
        };
        let attemptedItems=null;
        let attemptedScope=null;
        queue.current=queue.current.then(async()=>{
          if(!valid()) return;
          if (change && state.needsReview) {
            // Do not apply quantity deltas against an uncertain prior write.
            settle();
            return;
          }
          if (!state.needsReview) state.error="";
          if (typeof navigator !== "undefined" && navigator.onLine === false && token) throw new Error("Offline");
          if(!token){
            const next=change?change(state.items):loadCart(key);
            if(change) localStorage.setItem(key,JSON.stringify(next));
            settle();
            update({items:next});

            const verified = await validateCartItems(next);

            if(!valid()) return;

            if(JSON.stringify(loadCart(key)) === JSON.stringify(next)){
              localStorage.setItem(key,JSON.stringify(verified));
              update({items:verified});
            }
            if (review) { state.needsReview=false; state.error=""; }
            return;
          }
          if(!change || state.version===undefined){
            update(await request());
            if(!valid() || afterOrder) return;
            for(const source of [key,"organigoCart_guest"]){
              const imports=loadCart(source);
              if(!imports.length) continue;
              const marker=source+"_mergeId";
              const mergeId=localStorage.getItem(marker)||crypto.randomUUID();
              localStorage.setItem(marker,mergeId);
              update(await request({mergeId,version:state.version,scope:state.scope,
                items:imports.map(cartPayload)}));
              if(!valid()) return;
              if(JSON.stringify(loadCart(source))===JSON.stringify(imports)) localStorage.removeItem(source);
              localStorage.removeItem(marker);
            }
          }
          if(change && valid()){
            const items=change(state.items).map(cartPayload);
            attemptedItems=items;
            attemptedScope=state.scope;
            const confirmed = await request({
              version:state.version,
              scope:state.scope,
              items
            });

            settle();
            update(confirmed);
          }
          if (review && valid()) { state.needsReview=false; state.error=""; }
        }).catch(async error=>{
          settle();
          if (!valid()) return;
          if (import.meta.env.DEV) console.debug("Cart sync failed", error?.name, error?.status);
          state.error=change || state.needsReview
            ? "Couldn't confirm your cart changes. Refresh and review the quantities."
            : "Couldn't update your cart. Please try again.";
          if (change) state.needsReview=true;
          displayOptimistic();
          // Reconcile an uncertain write with a GET, never replay the PUT.
          if (token && attemptedItems && error?.status !== 429 && navigator.onLine !== false) {
            try {
              const confirmed=await request();
              if (!valid()) return;
              const canonical=items=>JSON.stringify(items.map(row=>JSON.stringify([row.productId,row.storeId || null,Number(row.quantity)])).sort());
              update(confirmed);
              if (attemptedItems && confirmed.scope===attemptedScope &&
                  canonical(confirmed.items.map(cartPayload))===canonical(attemptedItems)) {
                state.needsReview=false;
                state.error="";
              }
            } catch { state.version=undefined; }
          } else if (token) state.version=undefined;
        }).finally(()=>{
          settle();
          state.pending--;

          if(
            valid() &&
            state.pending===0 &&
            state.refreshPending
          ){
            state.refreshPending=false;
            state.run();
          }

          displayOptimistic();
          publish();
        });
      };
      let batchTimer=null;
      let buffered=[];

      function flushBatch(){
        clearTimeout(batchTimer);
        batchTimer=null;

        if(!buffered.length) return;

        const entries=buffered;
        buffered=[];

        if(!valid()) return;

        state.optimisticChanges =
          state.optimisticChanges.filter(
            entry=>!entries.includes(entry)
          );

        state.pending--;

        state.runImmediate(items=>
          entries.reduce(
            (current,entry)=>entry.change(current),
            items
          )
        );
      }

      state.cancelBatch=()=>{
        clearTimeout(batchTimer);
        batchTimer=null;
        buffered=[];
      };

      state.run=(change,afterOrder=false,review=false)=>{
        if(!valid()) return;
        if (change && state.needsReview) return;

        // V146_INSTANT_GUEST_CART
        if(!token && change){
          try{
            const next=change(loadCart(key));

            localStorage.setItem(
              key,JSON.stringify(next)
            );

            state.error="";
            update({items:next});
            publish();

            if(state.pending){
              state.refreshPending=true;
            }else{
              state.runImmediate();
            }
          }catch{
            state.error="Unable to save cart.";
            publish();
          }

          return;
        }

        if(!change){
          flushBatch();
          if (state.pending && !afterOrder) {
            state.refreshPending=true;
            return;
          }
          return state.runImmediate(change,afterOrder,review);
        }

        const entry={change};

        if(!buffered.length){
          state.pending++;

          batchTimer=setTimeout(
            flushBatch,180
          );
        }

        buffered.push(entry);
        state.optimisticChanges.push(entry);

        displayOptimistic();
        publish();

        if(buffered.length>=20){
          flushBatch();
        }
      };

      state.run();
    }
    let lastRefresh=Date.now();
    const refresh=(force=false)=>{
      const state=active.current;
      if(!state || navigator.onLine === false) return;
      if(document.visibilityState === "hidden") {
        if (force) lastRefresh=0;
        return;
      }
      if(state.pending){
        if (force) state.refreshPending=true;
        return;
      }
      if (!force && Date.now()-lastRefresh<30000) return;
      lastRefresh=Date.now();
      state.run();
    };
    const onReturn=()=>refresh();
    const onReconnect=()=>refresh(true);
    const onCatalog=()=>refresh(true);
    // V1482_CART_LOCATION_REFRESH
    let locationTimer=null;

    const refreshLocation=()=>{
      clearTimeout(locationTimer);
      locationTimer=setTimeout(()=>refresh(true),150);
    };

    const storage=e=>{
      if(e.key==="organigoSelectedLocation" ||
         e.key==="organigoDeliverySettings" ||
         e.key===null){
        refreshLocation();
        return;
      }
      if(e.key===catalogKey ||
         (e.key===getCartKey()&&!active.current?.token)) refresh(true);
    };
    connect();
    window.addEventListener("organigoAuthChanged",connect);
    window.addEventListener("storage",storage);
    window.addEventListener("focus",onReturn);
    document.addEventListener("visibilitychange",onReturn);
    window.addEventListener("online",onReconnect);
    window.addEventListener(catalogEvent,onCatalog);
    const timer=window.setInterval(()=>{
      if(document.visibilityState==="visible") refresh();
    },60000);
    window.addEventListener("organigoSelectedAddressUpdated",refreshLocation);
    window.addEventListener("organigoLocationUpdated",refreshLocation);
    window.addEventListener("organigoDeliverySettingsUpdated",refreshLocation);
    return ()=>{
      active.current?.cancelBatch?.();
      active.current=null;
      window.removeEventListener("organigoAuthChanged",connect);
      window.removeEventListener("storage",storage);
      window.removeEventListener("focus",onReturn);
      document.removeEventListener("visibilitychange",onReturn);
      window.removeEventListener("online",onReconnect);
      window.removeEventListener(catalogEvent,onCatalog);
      window.clearInterval(timer);
      clearTimeout(locationTimer);
      window.removeEventListener("organigoSelectedAddressUpdated",refreshLocation);
      window.removeEventListener("organigoLocationUpdated",refreshLocation);
      window.removeEventListener("organigoDeliverySettingsUpdated",refreshLocation);
    };
  },[]);
  const setCartItems=change=>active.current?.run(change);

  // =====================================
  // ADD PRODUCT
  // =====================================

  const addToCart = (product, count = 1) => {
    if (!Number.isInteger(count) || count < 1 || count > 100) return;
    const productId = cartProductId(product);
    const identity = cartIdentity(product);

    setCartItems((previousItems) => {
      const existing = previousItems.find(
        (item) => cartIdentity(item) === identity
      );

      if (existing) {
        return previousItems.map((item) =>
          cartIdentity(item) === identity
            ? withQuantity(item, Number(item.quantity || 0) + count)
            : item
        );
      }

      return [
        ...previousItems,
        withQuantity({ ...product, productId, id: identity }, count),
      ];
    });
  };

  // =====================================
  // INCREASE QUANTITY
  // =====================================

  const increaseQuantity = (id) => {
    setCartItems((items) =>
      items.map((item) =>
        cartIdentity(item) === String(id)
          ? withQuantity(item, Number(item.quantity || 0) + 1)
          : item
      )
    );
  };

  // =====================================
  // DECREASE QUANTITY
  // =====================================

  const decreaseQuantity = (id) => {
    setCartItems((items) =>
      items
        .map((item) =>
          cartIdentity(item) === String(id)
            ? withQuantity(item, Number(item.quantity || 0) - 1)
            : item
        )
        .filter((item) => item.quantity > 0)
    );
  };

  // =====================================
  // REMOVE PRODUCT
  // =====================================

  const removeFromCart = (id) => {
    setCartItems((items) =>
      items.filter(
        (item) => cartIdentity(item) !== String(id)
      )
    );
  };

  // =====================================
  // CLEAR CART
  // =====================================

  const clearCart = () => {
    setCartItems(()=>[]);
  };

  // =====================================
  // TOTAL ITEMS
  // =====================================

  const cartCount = cartItems.reduce(
    (total, item) =>
      total + Number(item.quantity || 0),
    0
  );

  // =====================================
  // TOTAL PRICE
  // =====================================

  const cartTotal = cartItems.reduce(
    (total, item) =>
      total +
      Number(item.price || 0) *
        Number(item.quantity || 0),
    0
  );

  return (
    <CartContext.Provider
      value={{
        sync, retryCart:()=>active.current?.run(null,false,true), refreshCart:()=>active.current?.run(), afterOrder:()=>active.current?.run(null,true),
        cartItems,
        addToCart,
        increaseQuantity,
        decreaseQuantity,
        removeFromCart,
        clearCart,
        cartCount,
        cartTotal,
      }}
    >
      {children}
    </CartContext.Provider>
  );
}
