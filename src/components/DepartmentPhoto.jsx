import { useState } from "react";

const photos = {
  login: {Fresh: "1624668430039-0175a0fbf006", Food: "1742281257707-0c7f7e5ca9c6", Market: "1740501813766-067394db5b64"},
  landing: {Fresh: "1755572244975-185f5eab8542", Food: "1789991894901-440c1f00edb3", Market: "1707037420546-5810b4f79cff"},
  shop: {Fresh: "1609126986933-e3c84f19d49c", Food: "1789993494855-1f89bb27fecb", Market: "1767327142231-ae442ca63fe2"},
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
