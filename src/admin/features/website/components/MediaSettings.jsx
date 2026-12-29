import MediaUpload from "./MediaUpload";

export default function MediaSettings({
  section,
  onChange,
  onPosterUpload,
  disabled, fixedLayout=false
}) {
  return (
    <div className="wc-media-settings">

      <h4>Media appearance</h4>

      {!fixedLayout&&<div className="wc-layout-options">
        {[
          ["full", "Full width"],
          ["left", "Media left"],
          ["right", "Media right"]
        ].map(([value, label]) => (
          <button
            key={value}
            type="button"
            disabled={disabled}
            aria-pressed={
              (section.layout || "full") === value
            }
            className={
              "wc-layout-option " +
              ((section.layout || "full") === value
                ? "selected" : "")
            }
            onClick={() => onChange("layout", value)}
          >
            <span
              className={"wc-layout-diagram " + value}
              aria-hidden="true"
            >
              <span className="wc-diagram-media"/>
              <span className="wc-diagram-text">
                <i/><i/><i/>
              </span>
            </span>
            {label}
          </button>
        ))}
      </div>}

      <div className="wc-media-fields">

        {!fixedLayout&&<><label>
          Aspect ratio
          <select
            value={section.aspectRatio || "16:9"}
            disabled={disabled}
            onChange={e =>
              onChange("aspectRatio", e.target.value)
            }
          >
            <option value="16:9">Landscape — 16:9</option>
            <option value="4:3">Standard — 4:3</option>
            <option value="1:1">Square — 1:1</option>
            <option value="original">Original size</option>
          </select>
        </label>

        <label>
          Photo fitting
          <select
            value={section.imageFit || "contain"}
            disabled={disabled}
            onChange={e =>
              onChange("imageFit", e.target.value)
            }
          >
            <option value="contain">Show full photo</option>
            <option value="cover">Fill frame — crop</option>
          </select>
        </label></>}

        <label>
          Media caption
          <input
            value={section.caption || ""}
            maxLength={300}
            disabled={disabled}
            placeholder="Describe this photo or video"
            onChange={e =>
              onChange("caption", e.target.value)
            }
          />
        </label>

        <label>
          Photo alternative text
          <input
            value={section.altText || ""}
            maxLength={200}
            disabled={disabled}
            placeholder="Describe the visible photo"
            onChange={e =>
              onChange("altText", e.target.value)
            }
          />
        </label>

      </div>

      {(section.video || section.poster) && (
        <div className="wc-video-poster">
          <h4>Video thumbnail</h4>

          <MediaUpload
            type="image"
            value={section.poster || ""}
            disabled={disabled}
            onUpload={onPosterUpload}
            onRemove={() => onChange("poster", "")}
          />
        </div>
      )}

    </div>
  );
}
