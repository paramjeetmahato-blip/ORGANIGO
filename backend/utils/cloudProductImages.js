
const crypto = require("crypto");
const cloudinary = require("cloudinary").v2;
const { validateImage } = require("./productImages");

function cloudError(message, statusCode = 503) {
  const error = new Error(message);
  error.statusCode = statusCode;
  return error;
}

function isCloudConfigured() {
  return [
    "CLOUDINARY_CLOUD_NAME",
    "CLOUDINARY_API_KEY",
    "CLOUDINARY_API_SECRET"
  ].every(key => {
    const value = process.env[key]?.trim();

    return Boolean(
      value &&
      !value.includes("*") &&
      !value.startsWith("YOUR_")
    );
  });
}

function configureCloudinary() {
  if (!isCloudConfigured()) {
    throw cloudError("Cloud image storage is not configured.");
  }

  cloudinary.config({
    cloud_name: process.env.CLOUDINARY_CLOUD_NAME,
    api_key: process.env.CLOUDINARY_API_KEY,
    api_secret: process.env.CLOUDINARY_API_SECRET,
    secure: true
  });
}

async function uploadProductImage(value) {
  const image = validateImage(value);

  // Existing HTTPS and local images remain compatible.
  if (!image.startsWith("data:")) {
    return image;
  }

  configureCloudinary();

  const buffer = Buffer.from(
    image.split(",")[1],
    "base64"
  );

  const hash = crypto
    .createHash("sha256")
    .update(buffer)
    .digest("hex");

  const publicId = "organigo/products/" + hash;

  try {
    const result = await cloudinary.uploader.upload(image, {
      public_id: publicId,
      resource_type: "image",
      overwrite: false,
      unique_filename: false,
      timeout: 30000,
      tags: ["organigo", "product-image"]
    });

    if (!result.secure_url) {
      throw new Error("Missing image URL");
    }

    return validateImage(result.secure_url);

  } catch (error) {
    console.error(
      "Cloud image upload failed:",
      error.http_code || "UNKNOWN"
    );

    throw cloudError(
      "Photo upload failed. Please try again."
    );
  }
}

async function uploadProductImages(images) {
  if (!Array.isArray(images) || images.length > 4) {
    throw cloudError("Maximum four images allowed.", 400);
  }

  // Validate every image before starting uploads.
  const validated = [...new Set(images.map(validateImage))];

  const uploaded = [];

  for (const image of validated) {
    uploaded.push(await uploadProductImage(image));
  }

  return [...new Set(uploaded)];
}

module.exports = {
  configureCloudinary,
  isCloudConfigured,
  uploadProductImage,
  uploadProductImages
};
