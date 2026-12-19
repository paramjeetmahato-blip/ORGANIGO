import { useState } from "react";

const photos = {
  login: {Fresh: "1540420773420-3366772f4999"},
  landing: {Fresh: "1542838132-92c53300491e"},
  shop: {Fresh: "1610348725531-843dff563e2c", Food: "1565557623262-b51c2513a641", Market: "1543168256-418811576931"},
  cards: {Fresh: "1657288089316-c0350003ca49", Food: "1789994405563-b372d9a270c2", Market: "1767514562412-91a63641cde1"}
};
const backups = {Fresh:"fresh-cut",Food:"school-tiffin",Market:"grocery"};

export default function DepartmentPhoto({name, collection="shop", width=320, priority=false, desktop=false}) {
  const [failed,setFailed] = useState("");
  const photo = photos[collection][name];
  const backup = backups[name];
  const src = failed === photo ? "/services/"+backup+".jpg" :
    "https://images.unsplash.com/photo-"+photo+"?auto=format&fit=crop&w="+width+"&q=84";
  return <picture className="department-photo">
    {desktop && <source media="(max-width:760px)" srcSet="data:image/gif;base64,R0lGODlhAQABAAD/ACwAAAAAAQABAAACADs=" />}
    <img src={src} alt="" decoding="async" referrerPolicy="no-referrer"
      loading={priority ? "eager" : "lazy"} fetchPriority={priority ? "high" : "auto"}
      onError={()=>setFailed(photo)} />
  </picture>;
}
