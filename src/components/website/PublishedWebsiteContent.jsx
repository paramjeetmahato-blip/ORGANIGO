import "./PublishedWebsiteContent.css";
import WebsiteSection from "./WebsiteSection";

export default function PublishedWebsiteContent({
  content,
  showTitle = true
}) {
  if (!content) return null;

  return (
    <div className="og-published-content">

      {showTitle && (
        <h1>{content.title}</h1>
      )}

      {content.sections.map((section, index) => (
        <WebsiteSection
          key={index}
          section={section}
        />
      ))}

    </div>
  );
}
