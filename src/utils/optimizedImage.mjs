import {testingMediaUrl} from "./frontendTestingMedia.mjs";
import {mediaFallbackSvg,mediaDisplayLabel} from "./mediaLabels.mjs";

export const IMAGE_SIZES = Object.freeze({
  thumbnail: 160,
  card: 400,
  detail: 800
});

export function optimizedImage(src, preset = "card") {
  if (typeof src !== "string" || !src) {
    return src || "";
  }

  const size = IMAGE_SIZES[preset];

  if (!size) return src;

  const mapped=testingMediaUrl(src,size);
  if(mapped!==src)return mapped;

  try {
    const url = new URL(src);

    if (
      url.protocol !== "https:" ||
      url.hostname !== "res.cloudinary.com" ||
      url.username ||
      url.password
    ) {
      return src;
    }

    const match = url.pathname.match(
      /^\/oz9kr1te\/image\/upload\/(v\d+\/organigo\/products\/[a-f0-9]{64}\.(?:webp|jpg|jpeg|png))$/i
    );

    if (!match) return src;

    const transformation =
      "c_fit,h_" + size +
      ",w_" + size +
      "/f_auto,q_auto:good/";

    return url.origin +
      "/oz9kr1te/image/upload/" +
      transformation +
      match[1];

  } catch {
    return src;
  }
}

export function responsiveImageSet(src) {
  const small = optimizedImage(src, "thumbnail");
  const medium = optimizedImage(src, "card");
  const large = optimizedImage(src, "detail");

  if (!src || small === src || medium === src || large === src) {
    return undefined;
  }

  return [
    small + " 160w",
    medium + " 400w",
    large + " 800w"
  ].join(", ");
}

export function imageCandidates(source, extras=[], preset="card") {
  const originals=[source,...(Array.isArray(extras)?extras:[])].filter(v=>typeof v==="string" && v.trim());
  return [...new Set(originals.flatMap(src=>[optimizedImage(src,preset),src]))];
}

export function retryOriginal(event,src,onFailure) {
  const img=event.currentTarget;
  if((img.getAttribute("src")||"").startsWith("data:image/svg+xml,"))return;
  if(src && img.getAttribute("src")!==src) {
    img.removeAttribute("srcset");
    img.src=src;
    return;
  }
  if(onFailure) onFailure();
  else {
    img.removeAttribute("srcset");
    img.alt=mediaDisplayLabel(src,img.alt);
    img.src=mediaFallbackSvg(src,img.alt);
  }
}
