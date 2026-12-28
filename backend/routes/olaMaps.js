const router = require("express").Router();
const {rateLimit} = require("express-rate-limit");
const {randomUUID} = require("node:crypto");

const point = (lat, lng) => Number.isFinite(lat) && Number.isFinite(lng)
  && lat >= 6 && lat <= 38 && lng >= 68 && lng <= 98;
const text = value => typeof value === "string" ? value.trim().slice(0, 500) : "";

function suggestion(place) {
  const {lat, lng} = place?.geometry?.location || {};
  const description = text(place?.description);
  if (!point(lat, lng) || !description || !text(place.place_id)) return null;
  const types = Array.isArray(place.types) ? place.types : [];
  return {
    place_id: text(place.place_id), name: text(place.structured_formatting?.main_text) || description.split(",")[0],
    display_name: description, lat, lon: lng,
    approximate: types.some(t => ["locality","postal_code","administrative_area_level_1","administrative_area_level_2"].includes(t))
  };
}

function address(result) {
  const parts = Array.isArray(result?.address_components) ? result.address_components : [];
  const part = type => text(parts.find(c => Array.isArray(c.types) && c.types.includes(type))?.long_name);
  if (!text(result?.formatted_address)) return null;
  return {display_name:text(result.formatted_address),address:{
    road:part("route"),suburb:part("sublocality_level_1") || part("sublocality") || part("neighborhood"),
    city:part("locality") || part("administrative_area_level_3") || part("administrative_area_level_2"),
    state:part("administrative_area_level_1"),postcode:part("postal_code")
  }};
}

function provider(path, params, key, method="GET") {
  const url = new URL(path, "https://api.olamaps.io");
  url.search = new URLSearchParams({...params, api_key:key});
  return fetch(url, {method, headers:{"X-Request-Id":randomUUID()}, redirect:"error", signal:AbortSignal.timeout(4800)});
}

router.use((req,res,next)=>{
  res.set("Cache-Control","private, no-store");
  if (!process.env.OLA_MAPS_API_KEY?.trim()) return res.sendStatus(503);
  next();
});

router.post("/places", rateLimit({windowMs:60000,limit:40}), async(req,res)=>{
  const {query,lat,lng} = req.body || {};
  const search = query !== undefined;
  if (search && (typeof query !== "string" || query.trim().length<3 || query.length>180)) return res.sendStatus(400);
  if ((!search || lat!==undefined || lng!==undefined) && !point(lat,lng)) return res.sendStatus(400);
  const params = search ? {input:query.trim(), ...(lat!==undefined && {location:lat+","+lng})} : {latlng:lat+","+lng};
  try {
    const response = await provider(search?"/places/v1/autocomplete":"/places/v1/reverse-geocode",params,process.env.OLA_MAPS_API_KEY.trim());
    if (!response.ok) return res.sendStatus(502);
    const data = await response.json();
    if (search && Array.isArray(data.predictions)) {
      return res.json(data.predictions.map(suggestion).filter(Boolean).slice(0,6));
    }
    const result = !search && address(data.results?.[0]);
    if (!result) return res.sendStatus(502);
    return res.json(result);
  } catch { return res.sendStatus(502); }
});

// Optional raster path from the provider dashboard. Never accept a URL from the client.
router.get("/tiles/:z/:x/:y", rateLimit({windowMs:60000,limit:180}), async(req,res)=>{
  const path = process.env.OLA_MAPS_RASTER_PATH || "";
  if (!/^\/tiles\/[a-zA-Z0-9_./{}-]+$/.test(path) || path.includes("..") ||
      !["{x}","{y}","{z}"].every(token=>path.includes(token))) return res.sendStatus(503);
  const {z,x,y} = req.params;
  if (![z,x,y].every(n=>/^\d{1,7}$/.test(n)) || +z>20 || +x>=2**z || +y>=2**z) return res.sendStatus(400);
  try {
    const response = await provider(path.replace("{z}",z).replace("{x}",x).replace("{y}",y),{},process.env.OLA_MAPS_API_KEY.trim());
    const type = response.headers.get("content-type")?.split(";")[0];
    if (!response.ok || !["image/png","image/jpeg","image/webp"].includes(type)) return res.sendStatus(502);
    res.type(type).send(Buffer.from(await response.arrayBuffer()));
  } catch { res.sendStatus(502); }
});


// Only Ola vector resources. Never forward a client URL, headers or query string.
router.get("/vector",rateLimit({windowMs:60000,limit:240}),async(req,res)=>{
  const path=req.query.path;
  if(typeof path!=="string" || path.length>600 || path.includes("..") ||
    !/^\/tiles\/vector\/[a-zA-Z0-9_., /@+-]+\.(json|png|pbf|mvt|webp)$/.test(path)) return res.sendStatus(400);
  const key=process.env.OLA_MAPS_API_KEY.trim();
  try {
    const upstream=await provider(path,{},key);
    if(!upstream.ok) return res.sendStatus(502);
    if(upstream.status===204) return res.status(204).end();
    const type=path.endsWith(".json")?"application/json":path.endsWith(".png")?"image/png":
      path.endsWith(".webp")?"image/webp":"application/x-protobuf";
    let body=Buffer.from(await upstream.arrayBuffer());
    if(type==="application/json"){
      const clean=body.toString().replaceAll(key,"").replaceAll(encodeURIComponent(key),"");
      body=Buffer.from(JSON.stringify(JSON.parse(clean)));
    } else if(body.includes(Buffer.from(key))) return res.sendStatus(502);
    res.set("Cache-Control","private, max-age=900").type(type).send(body);
  } catch {res.sendStatus(502)}
});

router.post("/directions",rateLimit({windowMs:60000,limit:10}),async(req,res)=>{
  const {from,to}=req.body||{};
  if(!point(from?.latitude,from?.longitude)||!point(to?.latitude,to?.longitude)) return res.sendStatus(400);
  const pair=p=>p.latitude+","+p.longitude;
  try{
    const upstream=await provider("/routing/v1/directions",{
      origin:pair(from),destination:pair(to),overview:"full",steps:"true"
    },process.env.OLA_MAPS_API_KEY.trim(),"POST");
    if(!upstream.ok) return res.sendStatus(502);
    const route=(await upstream.json()).routes?.[0];
    const leg=route?.legs?.[0];
    if(!leg || !text(route.overview_polyline) || !Number.isFinite(leg.distance) ||
      !Number.isFinite(leg.duration)) return res.sendStatus(502);
    res.json({line:route.overview_polyline,meters:leg.distance,seconds:leg.duration,
      steps:(leg.steps||[]).slice(0,250).map(step=>text(step.instructions||step.instruction)).filter(Boolean)});
  }catch{res.sendStatus(502)}
});
module.exports = router;
