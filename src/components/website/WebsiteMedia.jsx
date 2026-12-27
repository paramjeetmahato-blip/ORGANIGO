import { useState } from "react";
import "./WebsiteMedia.css";

function safeMediaUrl(value, type) {
  if (!value || typeof value !== "string") return "";

  try {
    const url = new URL(value);

    if (
      url.protocol !== "https:" ||
      url.hostname !== "res.cloudinary.com" ||
      url.username ||
      url.password ||
      url.port ||
      !url.pathname.includes("/" + type + "/upload/")
    ) return "";

    return url.href;

  } catch {
    return "";
  }
}

function MediaItem({ src, type, title, poster, altText }) {
  const [failed, setFailed] = useState(false);

  if (failed) {
    return (
      <div className="og-cms-media-fallback" role="status">
        <svg viewBox="0 0 24 24" fill="none"
          stroke="currentColor" strokeWidth="1.5"
          aria-hidden="true">
          <rect x="3" y="3" width="18" height="18" rx="3"/>
          <path d="m3 16 5-5 5 5 3-3 5 5"/>
          <circle cx="16" cy="8" r="2"/>
        </svg>
        <span>Media temporarily unavailable</span>
      </div>
    );
  }

  return (
    <div className={"og-cms-media-frame " + type}>
      {type === "image" ? (
        <img
          src={src}
          alt={altText || title || "Website section photo"}
          loading="lazy"
          decoding="async"
          onError={() => setFailed(true)}
        />
      ) : (
        <video
          src={src}
          poster={poster || undefined}
          controls
          playsInline
          preload="none"
          aria-label={title || "Website section video"}
          onError={() => setFailed(true)}
        />
      )}
    </div>
  );
}

export default function WebsiteMedia({
  image,
  video,
  poster,
  title,
  altText,
  caption,
  aspectRatio = "16:9",
  imageFit = "contain"
}) {
  const photoUrl = safeMediaUrl(image, "image");
  const videoUrl = safeMediaUrl(video, "video");
  const posterUrl = safeMediaUrl(poster, "image");
  const cover = /\.(mp4|webm)$/i.test(videoUrl)
    ? videoUrl.replace("/video/upload/", "/video/upload/so_1,w_960/").replace(/\.(mp4|webm)$/i, ".jpg")
    : "";

  if (!photoUrl && !videoUrl) return null;

  const ratioClass = {
    "16:9": "ratio-wide",
    "4:3": "ratio-standard",
    "1:1": "ratio-square",
    "original": "ratio-original"
  }[aspectRatio] || "ratio-wide";

  const fitClass =
    imageFit === "cover" ? "fit-cover" : "fit-contain";

  return (
    <div className={
      "og-cms-media " + ratioClass + " " + fitClass +
      (photoUrl && videoUrl ? " has-both" : "")
    }>
      {photoUrl && (
        <MediaItem
          key={photoUrl}
          src={photoUrl}
          type="image"
          title={title}
          altText={altText}
        />
      )}

      {videoUrl && (
        <MediaItem
          key={videoUrl}
          src={videoUrl}
          type="video"
          title={title}
          poster={posterUrl || photoUrl || cover}
        />
      )}

      {caption && (
        <p className="og-cms-media-caption">
          {caption}
        </p>
      )}
    </div>
  );
}
