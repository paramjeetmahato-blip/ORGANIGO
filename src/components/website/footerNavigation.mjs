// Never accept a CMS-provided redirect, unknown route, or arbitrary link target.
const paths = Object.freeze({
  shop:"/shop",meals:"/kitchen?view=own",daily:"/shop#daily-plans",
  overview:"/about",careers:"/about/careers",partner:"/about/partner",licenses:"/about/licenses",
  help:"/about/help",contact:"/about/contact",faqs:"/about/faqs","order-support":"/about/order-support",
  delivery:"/about/delivery",refund:"/about/refund",terms:"/about/terms",privacy:"/about/privacy","open-source":"/about/open-source"
});
export function readFooterNavigation(value){
  const groups={explore:["shop","meals","daily"],company:["overview","careers","partner","licenses"],support:["help","contact","faqs","order-support"],legal:["delivery","refund","terms","privacy","open-source"]};
  if(!Array.isArray(value)||value.length!==4)return [];
  const seen=new Set();const result=[];
  for(const group of value){
    if(!group||!Object.hasOwn(groups,group.id)||seen.has(group.id)||typeof group.title!=="string"||!group.title.trim()||!Array.isArray(group.links)||group.links.length!==groups[group.id].length)return [];
    seen.add(group.id);const ids=new Set();const links=[];
    for(const item of group.links){
      if(!item||!groups[group.id].includes(item.id)||ids.has(item.id)||paths[item.id]!==item.path||typeof item.label!=="string"||!item.label.trim())return [];
      ids.add(item.id);links.push({id:item.id,label:item.label,path:paths[item.id]});
    }
    result.push({id:group.id,title:group.title,links});
  }
  return result;
}
export function faqEntries(content){
  return Array.isArray(content?.sections)?content.sections.flatMap((section,index)=>
    section&&section.enabled!==false&&typeof section.heading==="string"&&section.heading.trim()&&typeof section.text==="string"&&section.text.trim()
      ? [{id:index,question:section.heading,answer:section.text}] : []):[];
}
