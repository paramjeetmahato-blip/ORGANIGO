import { deliveryHeaders } from "../utils/deliveryZones";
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
      const state={key,token,items:token?[]:loadCart(key),pending:0};
      active.current=state;
      display(state.items);
      const valid=()=>active.current===state && key===getCartKey();
      const request=async body=>{
        const response=await fetch(API+"/api/commerce/cart",{
          method:body?"PUT":"GET",headers:{...deliveryHeaders(),Authorization:"Bearer "+token,"Content-Type":"application/json"},
          body:body?JSON.stringify(body):undefined,signal:AbortSignal.timeout(18000)
        });
        const result=await response.json();
        if (!response.ok || !Array.isArray(result?.items)) {
          throw new Error(result?.message || "Cart sync failed.");
        }
        return result;
      };
      const update=data=>{
        state.items=data.items.map(item=>({
    ...item,
    productId:cartProductId(item),
    id:cartIdentity(item)
  }));
        state.version=data.version;
        state.scope=data.scope;
        if(valid()) display(state.items);
      };
      function publish(){
        if(valid()) setSync({busy:state.pending>0,error:state.error,version:state.version,scope:state.scope});
      }
      state.run=(change,afterOrder=false)=>{
        state.pending++;
        publish();
        queue.current=queue.current.then(async()=>{
          if(!valid()) return;
          state.error="";
          if(!token){
            const next=change?change(state.items):loadCart(key);
            if(change) localStorage.setItem(key,JSON.stringify(next));
            update({items:next});

            const verified = await validateCartItems(next);

            if(!valid()) return;

            if(JSON.stringify(loadCart(key)) === JSON.stringify(next)){
              localStorage.setItem(key,JSON.stringify(verified));
              update({items:verified});
            }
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
            update(await request({version:state.version,scope:state.scope,items}));
          }
        }).catch(async error=>{
          state.error=error.message;
          if(token && valid()) await request().then(update).catch(()=>{state.version=undefined;});
        }).finally(()=>{state.pending--;publish();});
      };
      state.run();
    }
    const refresh=()=>{if(!active.current?.pending) active.current?.run();};
    const storage=e=>{
      if(e.key===catalogKey ||
         (e.key===getCartKey()&&!active.current?.token)) refresh();
    };
    connect();
    window.addEventListener("organigoAuthChanged",connect);
    window.addEventListener("storage",storage);
    window.addEventListener("focus",refresh);
    window.addEventListener(catalogEvent,refresh);
    const timer=window.setInterval(()=>{
      if(document.visibilityState==="visible") refresh();
    },60000);
    window.addEventListener("organigoSelectedAddressUpdated",refresh);
    return ()=>{
      active.current=null;
      window.removeEventListener("organigoAuthChanged",connect);
      window.removeEventListener("storage",storage);
      window.removeEventListener("focus",refresh);
      window.removeEventListener(catalogEvent,refresh);
      window.clearInterval(timer);
      window.removeEventListener("organigoSelectedAddressUpdated",refresh);
    };
  },[]);
  const setCartItems=change=>active.current?.run(change);

  // =====================================
  // ADD PRODUCT
  // =====================================

  const addToCart = (product) => {
    const productId = cartProductId(product);
    const identity = cartIdentity(product);

    setCartItems((previousItems) => {
      const existing = previousItems.find(
        (item) => cartIdentity(item) === identity
      );

      if (existing) {
        return previousItems.map((item) =>
          cartIdentity(item) === identity
            ? {
                ...item,
                quantity: Number(item.quantity || 0) + 1,
              }
            : item
        );
      }

      return [
        ...previousItems,
        {
          ...product,
          productId,
          id: identity,
          quantity: 1,
        },
      ];
    });
  };

  // =====================================
  // INCREASE QUANTITY
  // =====================================

  const increaseQuantity = (id) => {
    setCartItems((items) =>
      items.map((item) =>
        String(item.id) === String(id)
          ? {
              ...item,
              quantity: Number(item.quantity || 0) + 1,
            }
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
          String(item.id) === String(id)
            ? {
                ...item,
                quantity: Number(item.quantity || 0) - 1,
              }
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
        (item) => String(item.id) !== String(id)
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
        sync, refreshCart:()=>active.current?.run(), afterOrder:()=>active.current?.run(null,true),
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
      {sync.error && <button className="cart-sync-warning" role="alert" style={{position:"fixed",top:8,left:"5%",maxWidth:"90%",zIndex:12000,background:"#fff3e5",padding:12,borderRadius:12}} onClick={()=>active.current?.run()}>{sync.error} · Retry</button>}
      {children}
    </CartContext.Provider>
  );
}
