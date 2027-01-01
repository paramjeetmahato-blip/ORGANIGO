function serviceCities(settings,branches,{legacyHub=false}={}){
  if(settings?.isDeliveryActive!==true)return [];
  const cities=new Map();
  const add=(city,state)=>{
    const name=typeof city==="string"?city.trim():"";
    const region=typeof state==="string"?state.trim():"";
    if(name) cities.set((name+"|"+region).toLowerCase(),[name,region].filter(Boolean).join(", "));
  };
  // Only pass branches returned by marketplace.published; never raw draft branches.
  for(const branch of branches) {
    if(branch.deliveryRadiusKm>0&&Number.isFinite(branch.location?.latitude)&&Number.isFinite(branch.location?.longitude))
      add(branch.address?.city,branch.address?.state);
  }
  if(legacyHub&&settings.storeCode==="CHAIBASA_MAIN"&&settings.deliveryRadiusKm>0&&Number.isFinite(settings.hubLatitude)&&Number.isFinite(settings.hubLongitude))
    add(settings.city||"Chaibasa",settings.state||"Jharkhand");
  return [...cities.values()].sort((a,b)=>a.localeCompare(b));
}
function growCards(records){
  const cards={};
  for(const record of records){
    if(!["partner","careers"].includes(record.slug)||!record.publishedAt||!record.published)continue;
    const section=record.published.sections?.find(s=>s.enabled!==false&&s.image);
    if(!section)continue;
    try{
      const url=new URL(section.image);
      if(url.protocol==="https:"&&url.hostname==="res.cloudinary.com"&&!url.username&&!url.password&&!url.port&&url.pathname.includes("/image/upload/")){
        cards[record.slug]={image:url.href,altText:typeof section.altText==="string"?section.altText:""};
      }
    }catch{/* No image rather than unverified external media. */}
  }
  return cards;
}
// Route identities are server-owned; CMS titles are plain text, never a URL.
const { pages } = require("../config/websiteDefaults");
function footerNavigation(titles){
  const title=(slug)=>typeof titles?.[slug]==="string"&&titles[slug].trim()
    ? titles[slug].trim() : pages[slug].title;
  const info=slug=>({id:slug,label:title(slug),path:slug==="overview"?"/about":"/about/"+slug});
  return [
    {id:"explore",title:"Explore",links:[
      {id:"shop",label:"All departments",path:"/shop"},
      {id:"meals",label:"Meals",path:"/kitchen?view=own"},
      {id:"daily",label:"DAILY+ plans",path:"/shop#daily-plans"}
    ]},
    {id:"company",title:"Company",links:["overview","careers","partner","licenses"].map(info)},
    {id:"support",title:"Help & support",links:["help","contact","faqs","order-support"].map(info)},
    {id:"legal",title:"Legal & policies",links:["delivery","refund","terms","privacy","open-source"].map(info)}
  ];
}
module.exports={serviceCities,growCards,footerNavigation};
