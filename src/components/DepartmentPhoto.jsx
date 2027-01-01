import TestingMediaImage from "./TestingMediaImage";
import {useBrand} from "../branding/brand";
import { useState } from "react";

const photos = {
  login: {Fresh: "1619566636858-adf3ef46400b"},
  landing: {Fresh: "1768734837803-54eb8c83e080"},
  shop: {Fresh: "1540420773420-3366772f4999", Kitchen: "1565557623262-b51c2513a641", Mart: "1543168256-418811576931"},
  cards: {Fresh: "1657288089316-c0350003ca49", Kitchen: "1789994405563-b372d9a270c2", Mart: "1767514562412-91a63641cde1"}
};
const backups = {Fresh:"fresh-cut",Kitchen:"school-tiffin",Mart:"grocery"};

export default function DepartmentPhoto({name, collection="shop", width=320, priority=false, desktop=false}) {
  const brand = useBrand();
  const field = ["shop","tabs"].includes(collection) ? {Fresh:"fresh",Kitchen:"food",Mart:"market"}[name] : collection;
  const custom = brand[field+"Photo"];
  const [failed,setFailed] = useState([]);
  if (collection === "tabs" && (!custom || failed.includes(custom))) {
    return <picture className="department-photo tab-still" aria-hidden="true" />;
  }
  const photo = photos[collection === "tabs" ? "shop" : collection][name];
  const backup = backups[name];
  const original =
    "https://images.unsplash.com/photo-"+photo+"?auto=format&fit=crop&w="+width+"&q=84";
  const src = [custom, collection === "landing" && "/services/table-preview.jpg", original].find(url => url && !failed.includes(url)) || "/services/"+(collection === "landing" ? "grocery" : backup)+".jpg";
  const label={Fresh:"Harvest",Kitchen:"Feast",Mart:"Mart"}[name]||name;
  return <picture className="department-photo">
    {desktop && <source media="(max-width:760px)" srcSet="data:image/gif;base64,R0lGODlhAQABAAD/ACwAAAAAAQABAAACADs=" />}
    <TestingMediaImage src={src} alt={label} decoding="async" referrerPolicy="no-referrer"
      loading={priority ? "eager" : "lazy"} fetchPriority={priority ? "high" : "auto"}
      onError={failed.includes(src)?undefined:()=>setFailed(previous=>previous.includes(src) ? previous : [...previous,src])} />
  </picture>;
}
