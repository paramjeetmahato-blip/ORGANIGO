import Icon from "../../../components/Icon";

const CARDS = [
  { key: "total", label: "Total stores", icon: "store" },
  { key: "active", label: "Active stores", icon: "store-active" },
  { key: "inactive", label: "Inactive stores", icon: "store-inactive" },
  { key: "own", label: "Own stores", icon: "store-own" },
  { key: "franchise", label: "Franchise stores", icon: "store-franchise" },
  { key: "partner", label: "Partner stores", icon: "store-partner" }
];

export default function StoreOverviewStats({
  statistics,
  loading
}) {
  return (
    <section
      className="og-store-stats"
      aria-label="Store network statistics"
      aria-busy={loading}
    >
      {CARDS.map(card => {
        const value = statistics?.[card.key];

        return (
          <article
            key={card.key}
            className={
              "og-store-stat og-store-stat-" + card.key
            }
          >
            <span
              className="og-store-stat-icon"
              aria-hidden="true"
            >
              <Icon name={card.icon} />
            </span>

            <span className="og-store-stat-label">
              {card.label}
            </span>

            <strong className="og-store-stat-value">
              {loading || !Number.isSafeInteger(value)
                ? "—"
                : value.toLocaleString("en-IN")}
            </strong>
          </article>
        );
      })}
    </section>
  );
}
