const cloudinary = require("cloudinary").v2;

const RULES = Object.freeze({
  image: {
    maxBytes: 5 * 1024 * 1024,
    formats: ["jpg", "jpeg", "png", "webp"]
  },
  video: {
    maxBytes: 50 * 1024 * 1024,
    formats: ["mp4", "webm"]
  }
});

function mediaError(message, status = 400) {
  const error = new Error(message);
  error.status = status;
  return error;
}

function parseMediaUrl(value, type) {
  if (!value) return null;

  const cloudName = process.env.CLOUDINARY_CLOUD_NAME;

  if (!cloudName || !RULES[type]) {
    throw mediaError("Media configuration unavailable.", 503);
  }

  let url;

  try {
    url = new URL(value);
  } catch {
    throw mediaError("Invalid media URL.");
  }

  const prefix =
    "/" + cloudName + "/" + type + "/upload/";

  if (
    url.protocol !== "https:" ||
    url.hostname !== "res.cloudinary.com" ||
    url.port ||
    url.username ||
    url.password ||
    url.search ||
    url.hash ||
    !url.pathname.startsWith(prefix)
  ) {
    throw mediaError("Unauthorized media URL.");
  }

  const path = url.pathname.slice(prefix.length);

  const match = path.match(
    /^v([0-9]+)\/(organigo\/website\/(image|video)\/[a-f0-9-]{36})\.([a-z0-9]+)$/
  );

  if (
    !match ||
    match[3] !== type ||
    !RULES[type].formats.includes(match[4])
  ) {
    throw mediaError("Invalid website media asset.");
  }

  return {
    url: url.href,
    publicId: match[2],
    version: Number(match[1]),
    format: match[4],
    type
  };
}

async function verifyWebsiteMedia(value, type) {
  const media = parseMediaUrl(value, type);

  if (!media) return "";

  const {
    CLOUDINARY_CLOUD_NAME,
    CLOUDINARY_API_KEY,
    CLOUDINARY_API_SECRET
  } = process.env;

  if (
    !CLOUDINARY_CLOUD_NAME ||
    !CLOUDINARY_API_KEY ||
    !CLOUDINARY_API_SECRET
  ) {
    throw mediaError("Media storage unavailable.", 503);
  }

  let asset;

  try {
    asset = await cloudinary.api.resource(
      media.publicId,
      {
        resource_type: type,
        type: "upload",
        cloud_name: CLOUDINARY_CLOUD_NAME,
        api_key: CLOUDINARY_API_KEY,
        api_secret: CLOUDINARY_API_SECRET,
        timeout: 10000
      }
    );
  } catch {
    throw mediaError("Unable to verify media asset.", 503);
  }

  if (
    asset.public_id !== media.publicId ||
    asset.resource_type !== type ||
    asset.type !== "upload" ||
    Number(asset.version) !== media.version ||
    asset.format !== media.format ||
    !RULES[type].formats.includes(asset.format) ||
    !Number.isSafeInteger(asset.bytes) ||
    asset.bytes <= 0 ||
    asset.bytes > RULES[type].maxBytes ||
    asset.secure_url !== media.url
  ) {
    throw mediaError("Media asset failed validation.");
  }

  return media.url;
}

async function verifyContentMedia(content) {
  const assets = new Map();

  for (const section of content.sections || []) {
    for (const field of ["image", "video", "poster"]) {
      const type = field === "poster" ? "image" : field;
      const value = section[field];

      if (value) {
        parseMediaUrl(value, type);
        assets.set(type + ":" + value, { value, type });
      }
    }
  }

  if (assets.size > 12) {
    throw mediaError("Too many media assets.");
  }

  // Sequential verification limits Cloudinary API load.
  for (const { value, type } of assets.values()) {
    await verifyWebsiteMedia(value, type);
  }

  return content;
}

module.exports = {
  parseMediaUrl,
  verifyWebsiteMedia,
  verifyContentMedia
};
