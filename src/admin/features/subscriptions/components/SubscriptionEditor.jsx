import { useEffect, useRef, useState } from "react";
import API from "../../../../services/api";
import "../styles/SubscriptionEditor.css";
import { getToken } from "../../../../utils/auth";

const FREQUENCIES = [
  ["DAILY", "Daily"],
  ["ALTERNATE_DAYS", "Alternate days"],
  ["WEEKLY", "Weekly"],
  ["MONTHLY", "Monthly"],
  ["CUSTOM_DAYS", "Custom days"]
];

async function request(path, body, signal) {
  const token = getToken();

  if (!token) throw new Error("Login required.");

  const response = await fetch(
    API + "/api/subscription-offers" + path,
    {
      method: body ? "PUT" : "GET",
      cache: "no-store",
      signal,
      headers: {
        Authorization: "Bearer " + token,
        "Content-Type": "application/json"
      },
      body: body ? JSON.stringify(body) : undefined
    }
  );

  const data = await response.json();

  if (getToken() !== token) {
    throw new Error("Session changed. Reload this page.");
  }

  if (!response.ok || data.success !== true) {
    throw Object.assign(
      new Error(data.message || "Request failed."),
      { status: response.status }
    );
  }

  return data;
}

function configuration(offer) {
  return {
    expectedVersion: offer?.__v ?? null,
    pricingMode: offer?.pricingMode ?? "DYNAMIC",
    purchaseMode: offer?.purchaseMode ?? "ONE_TIME",
    enabled: offer?.enabled ?? false,
    allowedFrequencies: offer?.allowedFrequencies ?? [],
    discountType: offer?.discountType ?? "NONE",
    discountValue: offer?.discountValue ?? 0,
    minimumDurationDays: offer?.minimumDurationDays ?? 1,
    maximumSubscribers: offer?.maximumSubscribers ?? 100,
    allowPause: offer?.allowPause ?? true,
    allowSkip: offer?.allowSkip ?? true,
    paymentMode: "PER_DELIVERY"
  };
}

function OfferForm({ path }) {
  const [data, setData] = useState(null);
  const [form, setForm] = useState(null);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState("");
  const [locked, setLocked] = useState(false);
  const [reload, setReload] = useState(0);
  const active = useRef(null);
  const saving = useRef(false);

  const [subscriptionScope, setSubscriptionScope] = useState([path, reload]);

  if (!Object.is(subscriptionScope[0], path) || !Object.is(subscriptionScope[1], reload)) {
    setSubscriptionScope([path, reload]);
    setForm(null);
    setMessage("");
    setLocked(false);
  }

  useEffect(() => {
    const controller = new AbortController();
    active.current = controller;


    request(path, null, controller.signal)
      .then(result => {
        if (controller.signal.aborted) return;
        setData(result);
        setForm(configuration(result.offer));
      })
      .catch(error => {
        if (!controller.signal.aborted) {
          setMessage(error.message);
        }
      });

    return () => controller.abort();
  }, [path, reload]);

  function update(patch) {
    setForm(previous => ({ ...previous, ...patch }));
    setMessage("");
  }

  async function save(event) {
    event.preventDefault();

    if (saving.current || locked || !form) return;

    saving.current = true;
    setBusy(true);
    setMessage("");

    const controller = active.current;

    try {
      const result = await request(
        path, form, controller.signal
      );

      if (controller.signal.aborted) return;

      if (!result.offer || result.auditRecorded !== true) {
        throw new Error("Save could not be verified.");
      }

      setForm(configuration(result.offer));
      setMessage("Subscription draft saved successfully.");
    } catch (error) {
      if (!controller.signal.aborted) {
        setMessage(error.message + " Reload before retrying.");
        setLocked(true);
      }
    } finally {
      saving.current = false;
      if (!controller.signal.aborted) setBusy(false);
    }
  }

  return (
    <section className="pi-variant-card">
      <h3>Subscription configuration</h3>

      {form && data && (
        <form onSubmit={save}>
          <p>
            {data.department} · Regular price ₹
            {(data.unitPaise / 100).toFixed(2)}
          </p>

          <fieldset disabled={busy || locked}>
            <div className="pi-form-grid">

              <label className="pi-field">
                Purchase mode
                <select
                  value={form.purchaseMode}
                  onChange={e => {
                    const mode = e.target.value;
                    update({
                      purchaseMode: mode,
                      enabled: mode !== "ONE_TIME",
                      allowedFrequencies:
                        mode === "ONE_TIME" ? [] : ["DAILY"],
                      discountType: "NONE",
                      discountValue: 0
                    });
                  }}
                >
                  <option value="ONE_TIME">One-time only</option>
                  <option value="BOTH">One-time & subscription</option>
                  <option value="SUBSCRIPTION_ONLY">
                    Subscription only — draft
                  </option>
                </select>
              </label>

              <label className="pi-field">
                Pricing policy
                <select
                  value={form.pricingMode}
                  onChange={e => update({
                    pricingMode: e.target.value
                  })}
                >
                  <option value="DYNAMIC">Dynamic price</option>
                  {data.department === "Kitchen" && (
                    <option value="FIXED">Fixed price</option>
                  )}
                </select>
              </label>

            </div>

            {form.enabled && (
              <>
                <h4>Delivery frequency</h4>

                <div className="pi-checkbox-grid">
                  {FREQUENCIES.map(([value, label]) => (
                    <label key={value}>
                      <input
                        type="checkbox"
                        checked={form.allowedFrequencies.includes(value)}
                        onChange={e => update({
                          allowedFrequencies: e.target.checked
                            ? [...form.allowedFrequencies, value]
                            : form.allowedFrequencies.filter(
                                item => item !== value
                              )
                        })}
                      />
                      {" "}{label}
                    </label>
                  ))}
                </div>

                <div className="pi-form-grid">

                  <label className="pi-field">
                    Discount type
                    <select
                      value={form.discountType}
                      onChange={e => update({
                        discountType: e.target.value,
                        discountValue: 0
                      })}
                    >
                      <option value="NONE">No discount</option>
                      <option value="FIXED">Fixed amount (₹)</option>
                      <option value="PERCENTAGE">Percentage (%)</option>
                    </select>
                  </label>

                  {form.discountType !== "NONE" && (
                    <label className="pi-field">
                      Discount value
                      <input
                        type="number"
                        min="0"
                        step="0.01"
                        required
                        max={form.discountType === "PERCENTAGE"
                          ? 99.99 : undefined}
                        value={form.discountValue / 100}
                        onChange={e => update({
                          discountValue: Math.round(
                            Number(e.target.value) * 100
                          )
                        })}
                      />
                    </label>
                  )}

                  {[
                    ["minimumDurationDays", "Minimum duration (days)", 365],
                    ["maximumSubscribers", "Maximum subscribers", 100000]
                  ].map(([key, label, max]) => (
                    <label className="pi-field" key={key}>
                      {label}
                      <input
                        type="number"
                        min="1"
                        max={max}
                        step="1"
                        required
                        value={form[key]}
                        onChange={e => update({
                          [key]: Number(e.target.value)
                        })}
                      />
                    </label>
                  ))}

                </div>

                <div className="pi-checkbox-grid">
                  {[
                    ["allowPause", "Allow pause and resume"],
                    ["allowSkip", "Allow skip delivery"]
                  ].map(([key, label]) => (
                    <label key={key}>
                      <input
                        type="checkbox"
                        checked={form[key]}
                        onChange={e => update({
                          [key]: e.target.checked
                        })}
                      />
                      {" "}{label}
                    </label>
                  ))}
                </div>

                <p>Payment: COD per delivery</p>
              </>
            )}

            <button type="submit" className="pi-primary-btn">
              {busy ? "Saving..." : "Save subscription draft"}
            </button>

          </fieldset>
        </form>
      )}

      <p role="status">{message}</p>

      <button
        type="button"
        className="pi-secondary-btn"
        disabled={busy}
        onClick={() => setReload(value => value + 1)}
      >
        Reload configuration
      </button>

      <p>Draft only. Recurring orders are not active.</p>
    </section>
  );
}

export default function SubscriptionEditor({ branchId }) {
  const [listings, setListings] = useState([]);
  const [page, setPage] = useState(1);
  const [hasMore, setHasMore] = useState(false);
  const [selected, setSelected] = useState("");
  const [pack, setPack] = useState("");
  const [message, setMessage] = useState("");
  const [loading, setLoading] = useState(true);

  const [listingScope, setListingScope] = useState([branchId, page]);

  if (!Object.is(listingScope[0], branchId) || !Object.is(listingScope[1], page)) {
    setListingScope([branchId, page]);
    setLoading(true);
    setSelected("");
    setPack("");
    setListings([]);
    setMessage("");
  }

  useEffect(() => {
    const controller = new AbortController();


    request(
      "/stores/" + branchId + "/listings?page=" + page,
      null,
      controller.signal
    )
      .then(result => {
        if (controller.signal.aborted) return;
        setListings(result.listings);
        setHasMore(result.hasMore);
      })
      .catch(error => {
        if (!controller.signal.aborted) {
          setMessage(error.message);
        }
      })
      .finally(() => {
        if (!controller.signal.aborted) setLoading(false);
      });

    return () => controller.abort();
  }, [branchId, page]);

  const listing = listings.find(item => item._id === selected);

  const path = listing && pack
    ? "/stores/" + branchId +
      "/prices/" + listing._id +
      "/packs/" + pack
    : null;

  return (
    <section className="pi-variant-section">
      <h3>Subscription Management</h3>
      <p>Configure recurring deliveries for this store.</p>

      <label className="pi-field">
        Select product
        <select
          disabled={loading}
          value={selected}
          onChange={e => {
            const item = listings.find(
              row => row._id === e.target.value
            );

            setSelected(e.target.value);
            setPack(item && !item.packs?.length
              ? "standard" : "");
          }}
        >
          <option value="">Choose product</option>
          {listings.map(item => (
            <option key={item._id} value={item._id}>
              {item.name} · {item.department} · {item.unit}
              {item.variantId
                ? " · Variant " + item.variantId.slice(-6)
                : ""}
            </option>
          ))}
        </select>
      </label>

      <button
        type="button"
        disabled={loading || page === 1}
        onClick={() => setPage(value => value - 1)}
      >
        Previous
      </button>

      {" Page " + page + " "}

      <button
        type="button"
        disabled={loading || !hasMore}
        onClick={() => setPage(value => value + 1)}
      >
        Next
      </button>

      {loading && <p>Loading products...</p>}
      {!loading && !listings.length && (
        <p>No eligible listings on this page.</p>
      )}

      {listing?.packs?.length > 0 && (
        <label className="pi-field">
          Select pack
          <select value={pack}
            onChange={e => setPack(e.target.value)}>
            <option value="">Choose pack</option>
            {listing.packs.map(item => (
              <option key={item._id} value={item._id}>
                {item.style} · {item.grams} g · ₹
                {(item.unitPaise / 100).toFixed(2)}
              </option>
            ))}
          </select>
        </label>
      )}

      {path && <OfferForm key={path} path={path}/>}

      {message && <p role="alert">{message}</p>}
    </section>
  );
}
