import { useState } from "react";

const photos = {
  Fresh: ["1610832958506-aa56368176cf", "grocery"],
  Food: ["1547592180-85f173990554", "school-tiffin"],
  Market: ["1542838132-92c53300491e", "grocery"]
};

export default function DepartmentPhoto({name, width=320, priority=false, desktop=false}) {
  const [failed,setFailed] = useState("");
  const [photo,backup] = photos[name];
  const src = failed === name ? "/services/"+backup+".jpg" :
    "https://images.unsplash.com/photo-"+photo+"?auto=format&fit=crop&w="+width+"&q=84";
  return <picture className="department-photo">
    {desktop && <source media="(max-width:760px)" srcSet="data:image/gif;base64,R0lGODlhAQABAAD/ACwAAAAAAQABAAACADs=" />}
    <img src={src} alt="" decoding="async" referrerPolicy="no-referrer"
      loading={priority ? "eager" : "lazy"} fetchPriority={priority ? "high" : "auto"}
      onError={()=>setFailed(name)} />
  </picture>;
}
