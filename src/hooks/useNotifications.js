import {
  useCallback,
  useEffect,
  useRef,
  useState
} from "react";

import { getToken } from "../utils/auth";

import {
  getNotifications,
  markNotificationRead,
  markAllNotificationsRead
} from "../services/notificationApi";

const REFRESH_INTERVAL = 60000;
const REQUEST_TIMEOUT = 15000;

export default function useNotifications() {
  const [notifications, setNotifications] = useState([]);
  const [unreadCount, setUnreadCount] = useState(0);
  const [loading, setLoading] = useState(true);
  const [updating, setUpdating] = useState(false);
  const [error, setError] = useState("");

  const mounted = useRef(false);
  const requestRef = useRef(null);
  const mutationRef = useRef(null);
  const sessionRef = useRef(null);

  const refresh = useCallback(async () => {
    if (!mounted.current) return;
    if (requestRef.current || mutationRef.current) return;

    const token = getToken();

    if (!token) {
      setNotifications([]);
      setUnreadCount(0);
      setLoading(false);
      return;
    }

    const controller = new AbortController();

    requestRef.current = controller;

    const timeout = setTimeout(
      () => controller.abort(),
      REQUEST_TIMEOUT
    );

    try {
      const data = await getNotifications({
        signal: controller.signal
      });

      if (
        !mounted.current ||
        controller.signal.aborted ||
        token !== getToken()
      ) return;

      setNotifications(
        Array.isArray(data.notifications)
          ? data.notifications
          : []
      );

      setUnreadCount(
        Number.isSafeInteger(data.unreadCount)
          ? Math.max(0, data.unreadCount)
          : 0
      );

      setError("");
    } catch (err) {
      if (
        mounted.current &&
        requestRef.current === controller &&
        token === getToken()
      ) {
        setError(
          err.name === "AbortError"
            ? "Notification request timed out."
            : err.message || "Unable to load notifications."
        );
      }
    } finally {
      clearTimeout(timeout);

      if (requestRef.current === controller) {
        requestRef.current = null;

        if (mounted.current) {
          setLoading(false);
        }
      }
    }
  }, []);

  const update = useCallback(async (id = null) => {
    if (!mounted.current || mutationRef.current) return;

    const token = getToken();

    if (!token) return;

    requestRef.current?.abort();
    requestRef.current = null;

    const controller = new AbortController();

    mutationRef.current = controller;

    const timeout = setTimeout(
      () => controller.abort(),
      REQUEST_TIMEOUT
    );

    setUpdating(true);

    try {
      if (id) {
        await markNotificationRead(id, {
          signal: controller.signal
        });
      } else {
        await markAllNotificationsRead({
          signal: controller.signal
        });
      }

      if (
        mounted.current &&
        token === getToken()
      ) {
        setError("");
      }
    } catch (err) {
      if (
        mounted.current &&
        mutationRef.current === controller &&
        token === getToken()
      ) {
        setError(
          err.name === "AbortError"
            ? "Update request timed out."
            : err.message || "Unable to update notifications."
        );
      }
    } finally {
      clearTimeout(timeout);

      if (mutationRef.current === controller) {
        mutationRef.current = null;

        if (mounted.current) {
          setUpdating(false);

          if (token === getToken()) {
            await refresh();
          }
        }
      }
    }
  }, [refresh]);

  useEffect(() => {
    mounted.current = true;
    sessionRef.current = getToken();

    function refreshVisible() {
      if (
        document.visibilityState === "visible" &&
        navigator.onLine
      ) {
        refresh();
      }
    }

    function handleSessionChange() {
      const token = getToken();

      if (token === sessionRef.current) return;

      sessionRef.current = token;

      requestRef.current?.abort();
      mutationRef.current?.abort();

      requestRef.current = null;
      mutationRef.current = null;

      setNotifications([]);
      setUnreadCount(0);
      setError("");
      setUpdating(false);
      setLoading(Boolean(token));

      if (token) refresh();
    }

    const initial = setTimeout(refresh, 0);

    const timer = setInterval(
      refreshVisible,
      REFRESH_INTERVAL
    );

    document.addEventListener(
      "visibilitychange",
      refreshVisible
    );

    window.addEventListener(
      "online",
      refreshVisible
    );

    window.addEventListener(
      "organigoAuthChanged",
      handleSessionChange
    );

    return () => {
      mounted.current = false;

      clearTimeout(initial);
      clearInterval(timer);

      requestRef.current?.abort();
      mutationRef.current?.abort();

      requestRef.current = null;
      mutationRef.current = null;

      document.removeEventListener(
        "visibilitychange",
        refreshVisible
      );

      window.removeEventListener(
        "online",
        refreshVisible
      );

      window.removeEventListener(
        "organigoAuthChanged",
        handleSessionChange
      );
    };
  }, [refresh]);

  return {
    notifications,
    unreadCount,
    loading,
    updating,
    error,
    refresh,
    markRead: update,
    markAllRead: () => update()
  };
}
