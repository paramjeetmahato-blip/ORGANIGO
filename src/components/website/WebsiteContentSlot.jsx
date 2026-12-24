import useWebsiteContent from "../../hooks/useWebsiteContent";
import PublishedWebsiteContent from "./PublishedWebsiteContent";

export default function WebsiteContentSlot({
  slug,
  children,
  showTitle = true
}) {
  const { content } = useWebsiteContent(slug);

  if (!content) {
    return children ?? null;
  }

  return (
    <PublishedWebsiteContent
      content={content}
      showTitle={showTitle}
    />
  );
}
