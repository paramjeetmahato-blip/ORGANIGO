const express = require("express");
const rateLimit = require("express-rate-limit");

const WebsiteContent = require("../models/WebsiteContent");
const mongoose = require("mongoose");
const WebsiteContentRevision =
  require("../models/WebsiteContentRevision");

// V147_ATOMIC_CMS

const cmsCloudinary = require("cloudinary").v2;
const { randomUUID } = require("node:crypto");

// V147_CMS_MEDIA_SIGNATURE


const {
  recordSecurityEvent
} = require("../utils/securityAuditService");

async function auditContent(req, record, event, session) {
  await recordSecurityEvent({
    actorId: req.user.userId,
    actorRole: "superadmin",
    event,
    outcome: "SUCCESS",
    severity: "INFO",
    targetId: record._id
  }, req, session);
}




const {
  protect,
  authorize
} = require("../middleware/auth");

const {
  allowedSlugs,
  validateContent: validateBaseContent
} = require("../utils/websiteContentValidation");

function validateContent(slug, input) {
  const content = validateBaseContent(slug, input);
  content.sections = content.sections.map((section, index) => {
    const enabled = input.sections[index].enabled;
    if (enabled !== undefined && typeof enabled !== "boolean") {
      const error = new Error("Invalid section visibility.");
      error.status = 400;
      throw error;
    }
    return { ...section, enabled: enabled !== false };
  });
  return content;
}

// V147_MEDIA_VERIFICATION

const {
  verifyContentMedia: verifyExistingContentMedia
} = require("../utils/websiteMediaSecurity");

// Verify mobile hero assets with exactly the same signed-media policy and combined quota.
async function verifyContentMedia(content) {
  return verifyExistingContentMedia({...content,sections:[...content.sections,...content.sections.filter(s=>s.mobileImage).map(s=>({image:s.mobileImage}))]});
}

const { pages: defaults, publicPage } = require("../config/websiteDefaults");
const router = express.Router();

router.use((req,res,next)=>{
  res.set("Cache-Control","no-store");
  next();
});

const adminLimiter = rateLimit({
  windowMs: 60000,
  limit: 60,
  standardHeaders: "draft-8",
  legacyHeaders: false,
  keyGenerator: req => "cms:" + req.user.userId
});

router.use(
  "/admin",
  protect,
  authorize("superadmin"),
  adminLimiter
);

function checkSlug(req,res,next){
  if(!allowedSlugs.includes(req.params.slug)){
    return res.status(404).json({
      success:false,
      message:"Website page not found."
    });
  }

  next();
}

function handleError(res,error){
  if(
    error.name==="VersionError" ||
    error.code===11000
  ){
    return res.status(409).json({
      success:false,
      message:"Content changed. Reload before saving."
    });
  }

  if(error.status===400 ||
     error.name==="ValidationError"){
    return res.status(400).json({
      success:false,
      message:"Invalid website content."
    });
  }

  if (error.status === 503) {
    return res.status(503).json({success:false,message:"Media verification temporarily unavailable."});
  }
  console.error("CMS error:",error.name);

  return res.status(500).json({
    success:false,
    message:"Unable to process website content."
  });
}

// ADMIN PAGE DIRECTORY

router.get("/admin/pages",async(req,res)=>{
  try{
    const records=await WebsiteContent.find()
      .select("slug version __v publishedAt updatedAt")
      .lean();

    const pages=allowedSlugs.map(slug=>{
      const record=records.find(row=>row.slug===slug);

      return {
        slug,
        exists:Boolean(record),
        version:record?.version??0,
        revision:record?.__v??null,
        publishedAt:record?.publishedAt??null,
        updatedAt:record?.updatedAt??null
      };
    });

    res.json({success:true,pages});
  }catch(error){
    handleError(res,error);
  }
});

// Existing attached media only; no new media collection or access to unrelated uploads.
router.get("/admin/media/library",async(req,res)=>{
  try {
    const records=await WebsiteContent.find({slug:{$in:allowedSlugs}}).select("slug draft.sections published.sections -_id").lean();
    const assets=new Map();
    for(const record of records)for(const page of [record.draft,record.published])for(const section of page?.sections||[]){
      for(const field of ["image","mobileImage","poster","video"]){
        const url=section[field],type=field==="video"?"video":"image";
        if(typeof url!=="string"||!url.startsWith("https://res.cloudinary.com/")||assets.has(url))continue;
        assets.set(url,{url,type,label:record.slug+" · "+section.heading});
      }
    }
    res.json({success:true,assets:[...assets.values()]});
  }catch(error){handleError(res,error);}
});

// ADMIN READ

router.get("/admin/:slug",checkSlug,async(req,res)=>{
  try{
    const content=await WebsiteContent
      .findOne({slug:req.params.slug})
      .select("-updatedBy")
      .lean();

    res.json({
      success:true,
      content:content||null,
      template:content ? null : defaults[req.params.slug]
    });
  }catch(error){
    handleError(res,error);
  }
});

// SAVE DRAFT

router.put("/admin/:slug",checkSlug,async(req,res)=>{
  try{
    const draft=validateContent(
      req.params.slug,
      req.body?.content
    );

    await verifyContentMedia(draft);

    const expectedRevision=req.body?.expectedRevision;

    let record=await WebsiteContent.findOne({
      slug:req.params.slug
    });

    if(!record){
      if(expectedRevision!==null){
        return res.status(409).json({
          success:false,
          message:"Reload page before creating content."
        });
      }

      record=new WebsiteContent({
        slug:req.params.slug,
        draft,
        updatedBy:req.user.userId
      });
    }else{
      if(!Number.isSafeInteger(expectedRevision) ||
         record.__v!==expectedRevision){
        return res.status(409).json({
          success:false,
          message:"Draft changed. Reload before saving."
        });
      }

      record.draft=draft;
      record.updatedBy=req.user.userId;
    }

    await mongoose.connection.transaction(async session => {
      await record.save({ session });
      await auditContent(
        req,
        record,
        "WEBSITE_CONTENT_DRAFT_SAVED",
        session
      );
    });

    res.json({
      success:true,
      revision:record.__v,
      version:record.version,
      message:"Draft saved successfully."
    });

  }catch(error){
    handleError(res,error);
  }
});


// CMS TRANSACTION ERROR

function cmsError(status, message) {
  const error = new Error(message);
  error.cmsStatus = status;
  return error;
}

function transactionError(res, error) {
  if ([400, 404, 409].includes(error.cmsStatus)) {
    return res.status(error.cmsStatus).json({
      success: false,
      message: error.message
    });
  }

  return handleError(res, error);
}

// ATOMIC PUBLISH

router.post(
  "/admin/:slug/publish",
  checkSlug,
  async (req, res) => {
    try {

      // V147_PUBLISH_MEDIA_PREFLIGHT

      const mediaExpectedRevision =
        req.body?.expectedRevision;

      const mediaCandidate =
        await WebsiteContent.findOne({
          slug: req.params.slug
        });

      if (!mediaCandidate) {
        throw cmsError(404, "Save a draft first.");
      }

      if (
        !Number.isSafeInteger(mediaExpectedRevision) ||
        mediaCandidate.__v !== mediaExpectedRevision
      ) {
        throw cmsError(
          409,
          "Draft changed. Reload before publishing."
        );
      }

      const verifiedMediaContent = validateContent(
        mediaCandidate.slug,
        mediaCandidate.draft.toObject()
      );

      await verifyContentMedia(verifiedMediaContent);

      const result = await mongoose.connection.transaction(
        async session => {

          const record = await WebsiteContent.findOne({
            slug: req.params.slug
          }).session(session);

          if (!record) {
            throw cmsError(404, "Save a draft first.");
          }

          if (
            !Number.isSafeInteger(req.body?.expectedRevision) ||
            record.__v !== req.body.expectedRevision
          ) {
            throw cmsError(
              409,
              "Draft changed. Reload before publishing."
            );
          }

          const content = validateContent(
            record.slug,
            record.draft.toObject()
          );

          if (
            String(record._id) !==
              String(mediaCandidate._id) ||
            record.__v !== mediaExpectedRevision ||
            JSON.stringify(content) !==
              JSON.stringify(verifiedMediaContent)
          ) {
            throw cmsError(
              409,
              "Content changed during media verification."
            );
          }

          if (!["footer", "licenses"].includes(record.slug) &&
              !content.sections.some(section => section.enabled)) {
            throw cmsError(400, "Include at least one visible section.");
          }
          record.published = content;
          record.version += 1;
          record.publishedAt = new Date();
          record.updatedBy = req.user.userId;

          await record.save({ session });

          await WebsiteContentRevision.create([{
            slug: record.slug,
            version: record.version,
            content,
            publishedBy: req.user.userId,
            publishedAt: record.publishedAt
          }], { session });

          await auditContent(
            req,
            record,
            "WEBSITE_CONTENT_PUBLISHED",
            session
          );

          return {
            version: record.version,
            revision: record.__v,
            publishedAt: record.publishedAt
          };
        }
      );

      res.json({
        success: true,
        ...result,
        message: "Website content published."
      });

    } catch (error) {
      transactionError(res, error);
    }
  }
);

// REVISION HISTORY

router.get(
  "/admin/:slug/history",
  checkSlug,
  async (req, res) => {
    try {
      const before = req.query.before === undefined
        ? null
        : Number(req.query.before);

      if (
        before !== null &&
        (!Number.isSafeInteger(before) || before < 1)
      ) {
        throw cmsError(400, "Invalid history cursor.");
      }

      const filter = { slug: req.params.slug };

      if (before !== null) {
        filter.version = { $lt: before };
      }

      const rows = await WebsiteContentRevision
        .find(filter)
        .select("version publishedAt -_id")
        .sort({ version: -1 })
        .limit(51)
        .lean();

      const revisions = rows.slice(0, 50);

      res.json({
        success: true,
        revisions,
        nextCursor: rows.length > 50
          ? revisions[49].version
          : null
      });

    } catch (error) {
      transactionError(res, error);
    }
  }
);

// READ PREVIOUS VERSION

router.get(
  "/admin/:slug/history/:version",
  checkSlug,
  async (req, res) => {
    try {
      const version = Number(req.params.version);

      if (!Number.isSafeInteger(version) || version < 1) {
        throw cmsError(400, "Invalid version.");
      }

      const revision = await WebsiteContentRevision
        .findOne({ slug: req.params.slug, version })
        .select("version content publishedAt -_id")
        .lean();

      if (!revision) {
        throw cmsError(404, "Version not found.");
      }

      res.json({ success: true, revision });

    } catch (error) {
      transactionError(res, error);
    }
  }
);

// RESTORE PREVIOUS VERSION TO DRAFT

router.post(
  "/admin/:slug/restore",
  checkSlug,
  async (req, res) => {
    try {
      const { version, expectedRevision } = req.body || {};

      if (
        !Number.isSafeInteger(version) ||
        version < 1 ||
        !Number.isSafeInteger(expectedRevision)
      ) {
        throw cmsError(400, "Invalid restore request.");
      }

      const record = await WebsiteContent.findOne({
        slug: req.params.slug
      });

      if (!record) {
        throw cmsError(404, "Page not found.");
      }

      if (record.__v !== expectedRevision) {
        throw cmsError(409, "Draft changed. Reload page.");
      }

      const previous = await WebsiteContentRevision.findOne({
        slug: req.params.slug,
        version
      }).lean();

      if (!previous) {
        throw cmsError(404, "Version not found.");
      }

      const restoredContent = validateContent(
        record.slug,
        previous.content
      );

      await verifyContentMedia(restoredContent);

      record.draft = restoredContent;

      record.updatedBy = req.user.userId;

      await mongoose.connection.transaction(async session => {
        await record.save({ session });
        await auditContent(
          req,
          record,
          "WEBSITE_CONTENT_RESTORED",
          session
        );
      });

      res.json({
        success: true,
        revision: record.__v,
        version: record.version,
        restoredFrom: version,
        message: "Previous version restored to draft."
      });

    } catch (error) {
      transactionError(res, error);
    }
  }
);


const cmsMediaLimiter = rateLimit({
  windowMs: 60 * 1000,
  limit: 5,
  standardHeaders: "draft-8",
  legacyHeaders: false,
  keyGenerator: req =>
    "cms-media:" + req.user.userId
});

router.post(
  "/admin/media/signature",
  cmsMediaLimiter,
  async (req, res) => {
    try {
      const { type } = req.body || {};

      if (!["image", "video"].includes(type)) {
        return res.status(400).json({
          success: false,
          message: "Unsupported media type."
        });
      }

      const cloudName = process.env.CLOUDINARY_CLOUD_NAME;
      const apiKey = process.env.CLOUDINARY_API_KEY;
      const apiSecret = process.env.CLOUDINARY_API_SECRET;

      if (!cloudName || !apiKey || !apiSecret) {
        return res.status(503).json({
          success: false,
          message: "Media storage is unavailable."
        });
      }

      // Separate restricted upload presets are required.
      const preset = type === "image"
        ? process.env.CMS_IMAGE_UPLOAD_PRESET
        : process.env.CMS_VIDEO_UPLOAD_PRESET;

      const formats = type === "image" ? ["jpg","jpeg","png","webp"] : ["mp4","webm"];
      let signedPreset = preset;
      if (!signedPreset) {
        // Provision only our dedicated signed presets. Never modify a shared preset.
        signedPreset = "organigo_cms_" + type + "_v1";
        const credentials = {cloud_name:cloudName, api_key:apiKey, api_secret:apiSecret, timeout:10000};
        let existing;
        try {
          existing = await cmsCloudinary.api.upload_preset(signedPreset, credentials);
        } catch (error) {
          if ((error?.error?.http_code ?? error?.http_code) !== 404) throw error;
          await cmsCloudinary.api.create_upload_preset({
            ...credentials, name: signedPreset, unsigned: false, overwrite: false, allowed_formats: formats
          });
        }
        if (existing && existing.unsigned !== false) {
          return res.status(503).json({success:false,message:"A signed CMS upload preset is required."});
        }
      }

      const params = {
        timestamp: Math.floor(Date.now() / 1000),
        public_id: "organigo/website/" + type + "/" + randomUUID(),
        upload_preset: signedPreset,
        allowed_formats: formats.join(","),
        overwrite: false
      };

      const signature =
        cmsCloudinary.utils.api_sign_request(
          params,
          apiSecret
        );

      return res.json({
        success: true,
        cloudName,
        apiKey,
        type,
        params,
        signature
      });

    } catch (error) {
      console.error("[CMS_MEDIA]", error.name);

      return res.status(500).json({
        success: false,
        message: "Unable to authorize media upload."
      });
    }
  }
);

// PUBLIC PUBLISHED CONTENT

router.get("/:slug",checkSlug,async(req,res)=>{
  try{
    const record=await WebsiteContent.findOne({
      slug:req.params.slug,
      publishedAt:{$ne:null}
    })
    .select("slug published version publishedAt -_id")
    .lean();

    const { slug, title, sections, version, publishedAt, landingSettings } = publicPage(req.params.slug, record);
    const content = { title, sections, ...(slug === "landing" ? {landingSettings} : {}) };
    if (slug === "footer") {
      const titles = await WebsiteContent.find({ publishedAt: { $ne:null } })
        .select("slug published.title -_id").lean();
      content.titles = Object.fromEntries(titles.filter(p => p.published?.title)
        .map(p => [p.slug, p.published.title]));
      const {growCards,footerNavigation}=require("../utils/footerDirectory");
      content.navigation=footerNavigation(content.titles);
      const cards=await WebsiteContent.find({slug:{$in:["partner","careers"]},publishedAt:{$ne:null}})
        .select("slug publishedAt published.sections -_id").lean();
      content.growCards=growCards(cards);
    }
    if (slug === "footer" || slug === "landing") {
      const {serviceCities}=require("../utils/footerDirectory");
      // Service areas are informational and do not replace address-level delivery checks.
      try {
        const settings=await require("../models/DeliverySettings").findOne({storeCode:"CHAIBASA_MAIN"})
          .select("storeCode city state hubLatitude hubLongitude deliveryRadiusKm isDeliveryActive").lean();
        const branches=settings?.isDeliveryActive===true?await require("../config/marketplace").published():[];
        content.serviceCities=serviceCities(settings,branches,{legacyHub:!process.env.COMMERCE_BRANCH_ID});
      } catch { content.serviceCities=null; }
    }
    res.json({success:true, slug, content, version, publishedAt});

  }catch(error){
    handleError(res,error);
  }
});

module.exports=router;
