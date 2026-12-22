const cities = [
  ["Chaibasa",22.5504,85.8025,"833201","chaibasa","chaibassa","चाईबासा"],
  ["Jamshedpur",22.8046,86.2029,"831001","jamshedpur","tata","tatanagar","जमशेदपुर"],
  ["Ranchi",23.3441,85.3096,"834001","ranchi","रांची"]
];

// City centres are browsing suggestions only, never saved delivery addresses.
export function cityMatches(query) {
  const key=query.toLowerCase().replace(/[\s,.-]/g,"").replace(/jharkhand(?:india)?$/,"");
  if(key.length<2) return [];
  return cities.flatMap(([city,lat,lon,pin,...aliases])=>{
    if(pin!==key && !aliases.some(alias=>alias.startsWith(key))) return [];
    return [{place_id:"city-"+city,name:city,lat:String(lat),lon:String(lon),
      display_name:city+", Jharkhand · Approximate city centre",
      address:{city,state:"Jharkhand"},approximate:true,
      exact:pin===key || aliases.includes(key)}];
  });
}
