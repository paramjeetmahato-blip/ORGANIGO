import { useState, useRef } from "react";
import WebsiteMedia from "../../../../components/website/WebsiteMedia";

export default function MediaUpload({
  type,
  value,
  onUpload,
  onRemove,
  disabled
}) {
  const inputRef = useRef(null);
  const [progress, setProgress] = useState(null);
  const [filename, setFilename] = useState("");

  const isImage = type === "image";
  const label = isImage ? "Photo" : "Video";

  async function selectFile(event) {
    const file = event.target.files?.[0];

    event.target.value = "";

    if (!file || disabled) return;

    setFilename(file.name);
    setProgress(0);

    try {
      await onUpload(file, setProgress);
    } finally {
      setProgress(null);
    }
  }

  return (
    <div className="wc-upload-card">
      <div className="wc-upload-heading">
        <strong>{label}</strong>
        <small>{isImage ? "Max 5 MB" : "Max 50 MB"}</small>
      </div>

      {value ? (
        <WebsiteMedia
          image={isImage ? value : ""}
          video={isImage ? "" : value}
          title={label + " preview"}
        />
      ) : (
        <div className="wc-upload-placeholder">
          <svg
            viewBox="0 0 24 24"
            fill="none"
            stroke="currentColor"
            strokeWidth="1.5"
            aria-hidden="true"
          >
            {isImage ? (
              <>
                <rect x="3" y="3" width="18" height="18" rx="3"/>
                <circle cx="15" cy="8" r="2"/>
                <path d="m3 17 6-6 6 6 3-3 3 3"/>
              </>
            ) : (
              <>
                <rect x="3" y="5" width="18" height="14" rx="3"/>
                <path d="m10 9 5 3-5 3z"/>
              </>
            )}
          </svg>

          <strong>Add {label.toLowerCase()}</strong>

          <small>
            {isImage ? "JPG, PNG, WebP" : "MP4, WebM"}
          </small>
        </div>
      )}

      <input
        ref={inputRef}
        type="file"
        hidden
        disabled={disabled}
        accept={
          isImage
            ? "image/jpeg,image/png,image/webp"
            : "video/mp4,video/webm"
        }
        onChange={selectFile}
      />

      {progress !== null && (
        <div className="wc-upload-progress" role="status">
          <small>{filename}</small>

          <progress
            value={progress}
            max={100}
            aria-label={label + " upload progress"}
          />

          <span>
            {progress < 99
              ? "Uploading " + progress + "%"
              : "Processing media..."}
          </span>
        </div>
      )}

      <div className="wc-upload-actions">
        <button
          type="button"
          className="wc-upload-button"
          disabled={disabled || progress !== null}
          onClick={() => inputRef.current?.click()}
        >
          {value ? "Replace " : "Upload "}{label}
        </button>

        {value && (
          <button
            type="button"
            className="wc-remove"
            disabled={disabled}
            onClick={onRemove}
          >
            Remove
          </button>
        )}
      </div>
    </div>
  );
}
