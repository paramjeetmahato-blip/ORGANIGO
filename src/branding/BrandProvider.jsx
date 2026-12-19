import { useEffect, useState } from "react";
import API from "../services/api";
import defaults from "../../backend/config/brandDefaults.json";
import { BrandContext } from "./brand";
import "../styles/common/brand.css";

export default function BrandProvider({children}) {
  const [brand,setBrand] = useState(defaults);
  useEffect(()=>{
    let controller;
    async function refresh(){
      controller?.abort();
      controller = new AbortController();
      const {signal} = controller;
      try {
        const response = await fetch(API+"/api/branding",{signal});
        if (!response.ok) return;
        const {config} = await response.json();
        if (!signal.aborted && config?.name) setBrand({...defaults,...config});
      } catch { /* Keep the last known configuration during network interruptions. */ }
    }
    refresh();
    window.addEventListener("brandPublished",refresh);
    return ()=>{controller?.abort(); window.removeEventListener("brandPublished",refresh);};
  },[]);
  useEffect(()=>{
    const root=document.documentElement;
    root.style.setProperty("--brand-primary",brand.primary);
    root.style.setProperty("--brand-secondary",brand.secondary);
    document.title=brand.name;
    const icon=document.querySelector('link[rel="icon"]');
    if(icon) icon.href=brand.favicon;
  },[brand]);
  return <BrandContext.Provider value={brand}>{children}</BrandContext.Provider>;
}
