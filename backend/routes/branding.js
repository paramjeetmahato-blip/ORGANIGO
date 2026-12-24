const router = require("express").Router();

// V146_BRANDING_CACHE

const {createCache}=require("../utils/ttlCache");

const brandingCache=createCache({
  ttlMs:300000,
  maxEntries:1,
  maxPending:4,
  maxBytes:256*1024
});

// V146Q_REGISTER_CACHE

require("../utils/catalogCache")
  .registerCache("publicBranding",brandingCache);

const {rateLimit} = require("express-rate-limit");
const {protect, authorize} = require("../middleware/auth");
const Revision = require("../models/BrandRevision");
const defaults = require("../config/brandDefaults.json");

function validLink(value, domain) {
  try {
    const u = new URL(value);
    return u.protocol === "https:" && !u.username && !u.password && !u.port &&
      [domain, "www." + domain].includes(u.hostname) && u.pathname.length > 1;
  } catch { return false; }
}

const photoDefaults = Object.fromEntries(Object.keys(defaults).filter(k => k.endsWith("Photo")).map(k => [k,""]));
function validate(config) {
  if (config && typeof config === "object" && !Array.isArray(config)) config = {...photoDefaults,...config};
  if (!config || Array.isArray(config) || typeof config !== "object" ||
      Object.keys(config).length !== Object.keys(defaults).length) return null;
  const result = {};
  for (const key of Object.keys(defaults)) {
    if (!Object.hasOwn(config,key) || typeof config[key] !== "string") return null;
    const v = config[key].trim();
    const max = key.endsWith("Photo") ? 1024 : {name:48,tagline:120,hours:120,company:600,logo:1024,favicon:1024}[key] || 240;
    if (v.length > max || /[<>]/.test(v) || [...v].some(c => c.charCodeAt(0) < 32)) return null;
    if (!v && defaults[key]) return null;
    if (["primary","secondary"].includes(key) && !/^#[a-f0-9]{6}$/i.test(v)) return null;
    if ((key.endsWith("Photo") || ["logo","favicon"].includes(key)) && v !== defaults[key] &&
        (!validLink(v,"res.cloudinary.com") || !/^https:\/\/res\.cloudinary\.com\/[\w-]+\/image\/upload\/[\w/.,%-]+\.(png|webp|jpe?g)$/i.test(v))) return null;
    if (v && ["phone","whatsapp"].includes(key) && !/^\+?[1-9]\d{9,14}$/.test(v)) return null;
    if (v && key === "email" && !/^[\w.+-]+@[\w.-]+\.[a-z]{2,}$/i.test(v)) return null;
    if (v && ["instagram","facebook","youtube"].includes(key) && !validLink(v,key+".com")) return null;
    result[key] = v;
  }
  return result;
}

const latest = () => Revision.findOne().sort({_id:-1}).lean();
router.get("/", async (req,res) => {
  res.set("Cache-Control","no-store");
  const branding=await brandingCache.get(
    "public-branding",
    async()=>{
      const row=await latest();

      return {
        version:row?._id || 0,
        config:{...defaults,...row?.config}
      };
    }
  );

  res.json(branding);
});

router.use(protect,authorize("superadmin"));
router.get("/history",async (req,res)=>{
  res.set("Cache-Control","private, no-store");
  const history = await Revision.find().sort({_id:-1}).limit(30).lean();
  res.json({history});
});

router.put("/",rateLimit({windowMs:60000,limit:12}),async (req,res)=>{
  const body = req.body || {};
  const {version,restore} = body;
  if (!Number.isSafeInteger(version) || version<0 ||
      (restore !== undefined && (!Number.isSafeInteger(restore) || restore<0 || restore>version)))
    return res.status(400).json({message:"Invalid revision."});
  const conflict = () => res.status(409).json({message:"Brand changed. Reload before editing."});
  if (((await latest())?._id || 0) !== version) return conflict();
  const config = validate(restore === undefined ? body.config :
    restore === 0 ? defaults : (await Revision.findById(restore).lean())?.config);
  if (!config) return res.status(400).json({message:"Check branding fields, image URLs and contact formats."});
  try {
    // The unique numeric _id serializes concurrent publishes without overwriting history.
    await Revision.create({_id:version+1,config,actor:req.user.userId,restoredFrom:restore});
    brandingCache.invalidate();

    return res.json({version:version+1,config});
  } catch (err) {
    if (err.code === 11000) return conflict();
    throw err;
  }
});
module.exports = router;
