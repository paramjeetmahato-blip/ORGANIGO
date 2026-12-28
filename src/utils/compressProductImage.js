const IMAGE_TYPES = [
  "image/jpeg",
  "image/png",
  "image/webp"
];

export const IMAGE_PRESETS = Object.freeze({
  thumbnail: {
    size: 160,
    targetBytes: 12 * 1024
  },
  card: {
    size: 400,
    targetBytes: 40 * 1024
  },
  detail: {
    size: 800,
    targetBytes: 120 * 1024
  }
});

async function withDecodedImage(file, callback) {
  if (!file || !IMAGE_TYPES.includes(file.type)) {
    throw new Error("Choose a JPG, PNG or WebP image.");
  }

  if (file.size > 10 * 1024 * 1024) {
    throw new Error("Original image must be smaller than 10 MB.");
  }

  const url = URL.createObjectURL(file);

  try {
    const image = new Image();

    image.src = url;
    await image.decode();

    if (
      !image.naturalWidth ||
      !image.naturalHeight ||
      image.naturalWidth * image.naturalHeight > 40000000
    ) {
      throw new Error("Image dimensions are too large or invalid.");
    }

    return await callback(image);

  } finally {
    URL.revokeObjectURL(url);
  }
}

function renderSquare(image, size, framing="fit") {
  const canvas = document.createElement("canvas");

  canvas.width = size;
  canvas.height = size;

  const ctx = canvas.getContext("2d");

  if (!ctx) {
    throw new Error("Image processing unavailable.");
  }

  if(framing==="original"){
    const scale=size/Math.max(image.naturalWidth,image.naturalHeight);
    canvas.width=Math.max(1,Math.round(image.naturalWidth*scale));
    canvas.height=Math.max(1,Math.round(image.naturalHeight*scale));
    ctx.drawImage(image,0,0,canvas.width,canvas.height);
    return canvas;
  }
  if(framing==="crop"){
    const edge=Math.min(image.naturalWidth,image.naturalHeight);
    ctx.drawImage(image,(image.naturalWidth-edge)/2,(image.naturalHeight-edge)/2,edge,edge,0,0,size,size);
    return canvas;
  }
  ctx.fillStyle = "#ffffff";
  ctx.fillRect(0, 0, size, size);

  ctx.imageSmoothingEnabled = true;
  ctx.imageSmoothingQuality = "high";

  const scale = Math.min(
    size / image.naturalWidth,
    size / image.naturalHeight,
    1
  );

  const width = image.naturalWidth * scale;
  const height = image.naturalHeight * scale;

  ctx.drawImage(
    image,
    (size - width) / 2,
    (size - height) / 2,
    width,
    height
  );

  return canvas;
}

function encodeWebP(canvas, quality) {
  return new Promise((resolve, reject) => {
    canvas.toBlob(blob => {
      if (!blob || blob.type !== "image/webp") {
        reject(new Error("WebP compression unavailable."));
        return;
      }

      resolve(blob);
    }, "image/webp", quality);
  });
}

function toDataURL(blob) {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();

    reader.onload = () => resolve(reader.result);
    reader.onerror = () => reject(
      new Error("Unable to read compressed image.")
    );

    reader.readAsDataURL(blob);
  });
}

async function optimize(image, preset) {
  const canvas = renderSquare(image, preset.size,preset.framing);

  let best = null;

  for (const quality of [0.88, 0.82, 0.76, 0.70, 0.64]) {
    const blob = await encodeWebP(canvas, quality);

    if (!best || blob.size < best.size) {
      best = blob;
    }

    if (blob.size <= preset.targetBytes) {
      break;
    }
  }

  return {
    blob: best,
    width: canvas.width,
    height: canvas.height,
    bytes: best.size,
    targetMet: best.size <= preset.targetBytes,
    type: "image/webp"
  };
}

export async function createProductImageVariants(file) {
  return withDecodedImage(file, async image => {
    const result = {};

    for (const [name, preset] of Object.entries(IMAGE_PRESETS)) {
      result[name] = await optimize(image, preset);
    }

    return result;
  });
}

// Existing upload compatibility.
export async function compressProductImage(file,framing="fit") {
  return withDecodedImage(file, async image => {
    const longest = Math.max(image.naturalWidth, image.naturalHeight);
    for (const size of new Set([800, 640, 480].map(limit => Math.min(limit, longest)))) {
      const result = await optimize(image, {
        size,
        framing,
        targetBytes: 120 * 1024
      });

      const data = await toDataURL(result.blob);

      if (data.length <= 200 * 1024) {
        return data;
      }
    }

    throw new Error(
      "Unable to compress image. Try a smaller photo."
    );
  });
}
