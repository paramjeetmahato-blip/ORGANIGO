import { useEffect, useId, useRef, useState } from "react";
import Icon from "./NotificationIcon";
import useNotifications from "../../hooks/useNotifications";
import "../../styles/common/Notifications.css";

const categories = [
  "ORDER",
  "INVENTORY",
  "PAYMENT",
  "REFUND",
  "SETTLEMENT",
  "SUBSCRIPTION",
  "KITCHEN",
  "DELIVERY",
  "SECURITY",
  "SYSTEM"
];

function formatDate(value) {
  const date = new Date(value);

  if (!value || Number.isNaN(date.getTime())) {
    return "";
  }

  return date.toLocaleString("en-IN", {
    day: "numeric",
    month: "short",
    hour: "numeric",
    minute: "2-digit",
    timeZone: "Asia/Kolkata"
  });
}

export default function NotificationCentre({ audience = "admin", historyLabel = false }) {
  const panelId = useId();
  const [open, setOpen] = useState(false);
  const [filter, setFilter] = useState("all");
  const [category, setCategory] = useState("all");

  const rootRef = useRef(null);
  const bellRef = useRef(null);

  const {
    notifications,
    unreadCount,
    loading,
    updating,
    error,
    refresh,
    markRead,
    markAllRead
  } = useNotifications();

  useEffect(() => {
    if (!open) return;

    function closeOutside(event) {
      if (!rootRef.current?.contains(event.target)) {
        setOpen(false);
      }
    }

    function closeEscape(event) {
      if (event.key === "Escape") {
        setOpen(false);
        bellRef.current?.focus();
      }
    }

    document.addEventListener("pointerdown", closeOutside);
    document.addEventListener("keydown", closeEscape);

    return () => {
      document.removeEventListener(
        "pointerdown", closeOutside
      );

      document.removeEventListener(
        "keydown", closeEscape
      );
    };
  }, [open]);

  useEffect(() => {
    function reset() {
      setOpen(false);
      setFilter("all");
      setCategory("all");
    }

    window.addEventListener("organigoAuthChanged", reset);

    return () => window.removeEventListener(
      "organigoAuthChanged", reset
    );
  }, []);

  const visible = notifications.filter(item =>
    (filter !== "unread" || !item.readAt) &&
    (category === "all" || item.category === category)
  );

  return (
    <div className="nc-root" data-audience={audience} ref={rootRef}>
      <button
        ref={bellRef}
        type="button"
        className="nc-bell"
        aria-label={`${historyLabel ? "Notification history" : "Notifications"}, ${unreadCount} unread`}
        aria-expanded={open}
        aria-controls={open ? panelId : undefined}
        onClick={() => {
          if (!open) refresh();
          setOpen(value => !value);
        }}
      >
        {historyLabel ? "Notification history" : <Icon name="bell"/>}

        {unreadCount > 0 && (
          <span className="nc-badge">
            {unreadCount > 99 ? "99+" : unreadCount}
          </span>
        )}
      </button>

      {open && (
        <section
          id={panelId}
          className="nc-panel"
          aria-label="Notification centre"
        >
          <div className="nc-header">
            <div>
              <small>{
    audience === "rider"
      ? "ORGANIGO DELIVERY"
      : audience === "customer"
        ? "ORGANIGO"
        : "ORGANIGO WORKSPACE"
  }</small>
              <h2>Notifications</h2>
              <p>{unreadCount} unread notifications</p>
            </div>

            <button
              type="button"
              className="nc-icon"
              aria-label="Close notifications"
              onClick={() => {
                setOpen(false);
                bellRef.current?.focus();
              }}
            >
              <Icon name="close"/>
            </button>
          </div>

          <div className="nc-actions">
            <button
              type="button"
              disabled={updating || !unreadCount}
              onClick={markAllRead}
            >
              Mark all as read
            </button>

            <button
              type="button"
              disabled={updating}
              onClick={refresh}
            >
              <Icon name="refresh"/>
              Refresh
            </button>
          </div>

          <div className="nc-filters">
            <button
              type="button"
              aria-pressed={filter === "all"}
              onClick={() => setFilter("all")}
            >
              All
            </button>

            <button
              type="button"
              aria-pressed={filter === "unread"}
              onClick={() => setFilter("unread")}
            >
              Unread
            </button>

            <select
              aria-label="Notification category"
              value={category}
              onChange={e => setCategory(e.target.value)}
            >
              <option value="all">All categories</option>

              {categories.map(item => (
                <option key={item} value={item}>
                  {item}
                </option>
              ))}
            </select>
          </div>

          {error && (
            <div className="nc-error" role="alert">
              {error}
            </div>
          )}

          <div className="nc-list" aria-busy={loading}>
            {loading ? (
              <p className="nc-empty">
                Loading notifications...
              </p>
            ) : visible.length === 0 ? (
              <div className="nc-empty">
                <Icon name="bell"/>
                <strong>
                  {error
                    ? "Notifications unavailable"
                    : "No notifications to display"}
                </strong>
                <p>
                  Important updates will appear here.
                </p>
              </div>
            ) : (
              visible.map(item => (
                <article
                  key={item._id}
                  className={
                    "nc-item" +
                    (!item.readAt ? " nc-unread" : "")
                  }
                >
                  <div className="nc-item-meta">
                    <span
                      className="nc-priority"
                      data-priority={item.priority}
                    >
                      {item.priority}
                    </span>

                    <small>{item.category}</small>
                  </div>

                  <strong>{item.title}</strong>
                  <p>{item.message}</p>

                  <div className="nc-item-footer">
                    <time>{formatDate(item.createdAt)}</time>

                    {!item.readAt && (
                      <button
                        type="button"
                        disabled={updating}
                        onClick={() => markRead(item._id)}
                      >
                        Mark as read
                      </button>
                    )}
                  </div>
                </article>
              ))
            )}
          </div>

          <div className="nc-footer">
            Showing up to 50 latest notifications
          </div>
        </section>
      )}
    </div>
  );
}
