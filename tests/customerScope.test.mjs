import test from "node:test";
import assert from "node:assert/strict";
import {createServer} from "vite";
import react from "@vitejs/plugin-react";
import {createElement as h,useState} from "react";
import {renderToStaticMarkup} from "react-dom/server";
import {MemoryRouter} from "react-router-dom";

test("mounted shop survives customer login and delivery scope changes",async t=>{
  class Storage extends Map{
    getItem(k){return this.get(k)??null}
    setItem(k,v){this.set(k,String(v))}
    removeItem(k){this.delete(k)}
  }
  globalThis.window=Object.assign(new EventTarget(),{matchMedia:()=>({matches:false}),location:{pathname:"/shop"}});
  globalThis.localStorage=new Storage();
  globalThis.sessionStorage=new Storage();
  const server=await createServer({configFile:false,optimizeDeps:{noDiscovery:true,include:[]},plugins:[react()],server:{middlewareMode:true,hmr:false,watch:null},appType:"custom"});
  t.after(async()=>{await server.close()});
  const {default:Home}=await server.ssrLoadModule("/src/pages/Home.jsx");
  const {CartContext}=await server.ssrLoadModule("/src/context/CartContext.jsx");
  const {saveSession}=await server.ssrLoadModule("/src/utils/auth.js");
  const {catalogHeaders}=await server.ssrLoadModule("/src/utils/deliveryZones.js");
  const point=JSON.stringify({source:"manual",latitude:22.55,longitude:85.8});
  localStorage.setItem("organigoSelectedLocation",point);
  const scopes=new Set();
  function Transition(){
    // Use a render-phase update to retain the real Home hook state across scopes.
    const [phase,setPhase]=useState(0);
    scopes.add(JSON.stringify(catalogHeaders()));
    const page=Home();
    if(phase===0){saveSession("test-session",{id:"demo",role:"customer"});setPhase(1)}
    if(phase===1){sessionStorage.setItem("organigoSelectedLocation",point);setPhase(2)}
    return page;
  }
  const html=renderToStaticMarkup(h(MemoryRouter,{initialEntries:["/shop"]},
    h(CartContext.Provider,{value:{cartItems:[],cartCount:0}},h(Transition))));
  assert.equal(scopes.size,2);
  assert.match(html,/shop-front/);
});
