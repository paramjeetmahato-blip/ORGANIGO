import {useBrand} from "./brand";
export default function BrandContacts(){
  const b=useBrand();
  const links=[
    ["Call "+b.phone,b.phone && "tel:"+b.phone],
    ["WhatsApp",b.whatsapp && "https://wa.me/"+b.whatsapp.replace("+","")],
    [b.email,b.email && "mailto:"+b.email],
    ["Instagram",b.instagram],["Facebook",b.facebook],["YouTube",b.youtube]
  ].filter(([,url])=>url);
  if (!links.length && !b.hours) return null;
  return <div className="brand-contacts">
    {b.hours && <span>Support hours · {b.hours}</span>}
    {links.map(([label,url])=><a key={url} href={url} target="_blank" rel="noopener noreferrer">{label}</a>)}
  </div>;
}
