const allowedSlugs = Object.freeze([
  "overview", "fresh", "kitchen", "mart",
  "careers", "partner", "terms", "privacy",
  "refund", "help", "faqs", "order-support",
  "delivery", "open-source", "licenses",
  "contact", "footer", "landing"
]);

const landingSlots = new Set(require("../config/landingDefaults.json").sections.map(section => section.slot));

function invalid(message) {
  const error = new Error(message);
  error.status = 400;
  throw error;
}

function text(value, max, label) {
  if (typeof value !== "string") {
    invalid(label + " must be text.");
  }

  const result = value.trim();

  if (!result || result.length > max) {
    invalid("Invalid " + label + ".");
  }

  return result;
}

function media(value, label) {
  if (value === undefined || value === "") return "";

  if (typeof value !== "string" || value.length > 2048) {
    invalid("Invalid " + label + ".");
  }

  let url;

  try {
    url = new URL(value);
  } catch {
    invalid("Invalid media URL.");
  }

  if (
    url.protocol !== "https:" ||
    url.username ||
    url.password ||
    url.hostname !== "res.cloudinary.com"
  ) {
    invalid("Only approved Cloudinary HTTPS media is allowed.");
  }

  return url.href;
}

// V147_ADVANCED_VALIDATION

function choice(value, allowed, fallback, label) {
  if (value === undefined) return fallback;

  if (!allowed.includes(value)) {
    invalid("Invalid " + label + ".");
  }

  return value;
}

function optionalText(value, max, label) {
  if (value === undefined) return "";

  if (typeof value !== "string" || value.length > max) {
    invalid("Invalid " + label + ".");
  }

  return value.trim();
}

function validateContent(slug, payload) {
  if (!allowedSlugs.includes(slug)) {
    invalid("Unknown website page.");
  }

  if (
    !payload ||
    typeof payload !== "object" ||
    Array.isArray(payload)
  ) {
    invalid("Invalid content.");
  }

  if (!Array.isArray(payload.sections) ||
      payload.sections.length > 40) {
    invalid("Invalid sections.");
  }

  const usedSlots = new Set();
  const result = {
    title: text(payload.title, 160, "title"),
    ...(slug === "landing" ? {landingSettings: require("./landingSettings").validateLandingSettings(payload.landingSettings)} : {}),
    sections: payload.sections.map(section => {
      if (!section || typeof section !== "object" || Array.isArray(section)) {
        invalid("Invalid section.");
      }

      if (slug === "landing" && (!landingSlots.has(section.slot) || usedSlots.has(section.slot))) {
        invalid("Invalid or duplicate landing section.");
      }
      if (slug === "landing") usedSlots.add(section.slot);
      return {
        ...(slug === "landing" ? {slot:section.slot,
          ...(["restaurant","retail","supplier","career"].includes(section.slot)?{
            partnerTarget:choice(section.partnerTarget,["","/about/contact",section.slot==="career"?"/about/careers":"/about/partner"],"","partner destination")
          }:{}), ctaLabel:optionalText(section.ctaLabel,40,"CTA label"), ...(section.slot==="hero"?{mobileImage:media(section.mobileImage,"mobile image"),mobilePosition:choice(section.mobilePosition,["center","top","bottom","left","right"],"center","mobile image position")}:{})} : {}),
        heading: text(section.heading, 160, "heading"),
        text: text(section.text, 12000, "section text"),
        image: media(section.image, "image"),
        video: media(section.video, "video"),

        poster: media(section.poster, "poster"),

        layout: choice(
          section.layout,
          ["full", "left", "right"],
          "full",
          "layout"
        ),

        aspectRatio: choice(
          section.aspectRatio,
          ["16:9", "4:3", "1:1", "original"],
          "16:9",
          "aspect ratio"
        ),

        imageFit: choice(
          section.imageFit,
          ["contain", "cover"],
          "contain",
          "image fitting"
        ),

        caption: optionalText(
          section.caption, 300, "caption"
        ),

        altText: optionalText(
          section.altText, 200, "alternative text"
        )
      };
    })
  };

  if (Buffer.byteLength(JSON.stringify(result)) > 256 * 1024) {
    invalid("Content exceeds maximum size.");
  }

  return result;
}

module.exports = {
  allowedSlugs,
  validateContent
};
