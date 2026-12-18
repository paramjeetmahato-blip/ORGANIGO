const MAX_IMAGES = 4;
const MAX_IMAGE_BYTES = 250 * 1024;

function invalid(message) {
  const error = new Error(message);
  error.statusCode = 400;
  throw error;
}

function validateImage(value) {
  if (typeof value !== "string") {
    invalid("Invalid product image.");
  }

  const image = value.trim();

  if (!image) {
    invalid("Empty product image.");
  }

  if (image.startsWith("data:")) {
    if (image.length > Math.ceil(MAX_IMAGE_BYTES / 3) * 4 + 64) {
      invalid("Image exceeds 250 KB.");
    }

    const match = image.match(
      /^data:image\/(jpeg|png|webp);base64,([A-Za-z0-9+/]+={0,2})$/
    );

    if (!match) {
      invalid("Unsupported image format.");
    }

    const buffer = Buffer.from(match[2], "base64");

    if (
      !buffer.length ||
      buffer.length > MAX_IMAGE_BYTES ||
      buffer.toString("base64") !== match[2]
    ) {
      invalid("Invalid image or image exceeds 250 KB.");
    }

    const type = match[1];

    const valid =
      type === "jpeg"
        ? buffer.length >= 3 &&
          buffer[0] === 255 &&
          buffer[1] === 216 &&
          buffer[2] === 255
        : type === "png"
        ? buffer.subarray(0, 8).equals(
            Buffer.from([137,80,78,71,13,10,26,10])
          )
        : buffer.length >= 12 &&
          buffer.toString("ascii", 0, 4) === "RIFF" &&
          buffer.toString("ascii", 8, 12) === "WEBP";

    if (!valid) {
      invalid("Invalid image content.");
    }

    return image;
  }

  if (image.length > 2048) {
    invalid("Image URL is too long.");
  }

  if (
    /^\/(products|categories|services)\/[a-zA-Z0-9/_-]+\.(jpg|jpeg|png|webp)$/i.test(image) &&
    !image.includes("//")
  ) {
    return image;
  }

  try {
    const url = new URL(image);

    if (
      url.protocol === "https:" &&
      !url.username &&
      !url.password
    ) {
      return image;
    }
  } catch {
    // Invalid URLs are rejected by the validation below.
  }

  invalid("Use a valid HTTPS image or supported image file.");
}

function buildProductImages(body, existingProduct) {
  if (body.images !== undefined) {
    if (
      !Array.isArray(body.images) ||
      body.images.length > MAX_IMAGES
    ) {
      invalid("Maximum four product images allowed.");
    }

    const images = [...new Set(
      body.images.map(validateImage)
    )];

    return {
      images,
      image: images[0] || "",
    };
  }

  // Existing single-image compatibility.
  if (body.image !== undefined) {
    if (body.image === existingProduct?.image) {
      return {};
    }

    if (body.image === "") {
      return {
        image: "",
        images: [],
      };
    }

    const image = validateImage(body.image);

    const previous = Array.isArray(existingProduct?.images)
      ? existingProduct.images.slice(1)
      : [];

    const images = [...new Set([
      image,
      ...previous
    ])].slice(0, MAX_IMAGES);

    return { image, images };
  }

  return {};
}

module.exports = {
  validateImage,
  buildProductImages,
  MAX_IMAGES,
  MAX_IMAGE_BYTES,
};
