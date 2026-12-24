import WebsiteMedia from "./WebsiteMedia";
import "./WebsiteSection.css";

export default function WebsiteSection({
  section,
  mobilePreview = false
}) {
  if (!section || section.enabled === false) return null;

  const hasMedia = Boolean(
    section.image || section.video
  );

  const layout =
    hasMedia &&
    ["left", "right"].includes(section.layout)
      ? section.layout
      : "full";

  return (
    <section className={
      "og-cms-section layout-" + layout +
      (mobilePreview ? " mobile-preview" : "")
    }>
      <div className="og-cms-section-inner">

        <div className="og-cms-section-copy">
          <h3>{section.heading}</h3>

          <p className="og-cms-section-text">
            {section.text}
          </p>
        </div>

        {hasMedia && (
          <div className="og-cms-section-visual">
            <WebsiteMedia
              image={section.image}
              video={section.video}
              poster={section.poster}
              title={section.heading}
              altText={section.altText}
              caption={section.caption}
              aspectRatio={section.aspectRatio}
              imageFit={section.imageFit}
            />
          </div>
        )}

      </div>
    </section>
  );
}
