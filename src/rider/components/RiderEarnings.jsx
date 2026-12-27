import { useEffect, useState } from "react";
import API_BASE_URL from "../../services/api";
import "../../styles/rider/RiderFinance.css";

const money = (paise) =>
  new Intl.NumberFormat("en-IN", {
    style: "currency",
    currency: "INR",
  }).format(paise / 100);

export default function RiderEarnings({
  token,
  onUnauthorized,
  compact = false,
  onOpen,
}) {
  const [data, setData] = useState(null);
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(true);
  const [revision, setRevision] = useState(0);

  useEffect(() => {
    const controller = new AbortController();

    async function load() {
      setLoading(true);
      setError("");

      try {
        const response = await fetch(
          `${API_BASE_URL}/api/rider-finance/me/summary`,
          {
            headers: {
              Authorization: `Bearer ${token}`,
            },
            cache: "no-store",
            signal: controller.signal,
          }
        );

        if (response.status === 401) {
          onUnauthorized();
          return;
        }

        const result = await response.json();

        if (!response.ok || !result.success || !result.totals || !result.wallet || !result.rates || !Array.isArray(result.earnings) || !Array.isArray(result.withdrawals)) {
          throw new Error(
            result.message || "Unable to load earnings."
          );
        }

        if (!controller.signal.aborted) {
          setData(result);
        }
      } catch (err) {
        if (!controller.signal.aborted) {
          setError(err.message);
        }
      } finally {
        if (!controller.signal.aborted) {
          setLoading(false);
        }
      }
    }

    load();

    return () => controller.abort();
  }, [token, revision, onUnauthorized]);

  if (loading) {
    return <div className="rf-card">Loading earnings...</div>;
  }

  if (error || !data) {
    return (
      <div className="rf-card" role="alert">
        <p>{error || "Earnings unavailable."}</p>
        <button
          className="rf-button"
          onClick={() => setRevision(v => v + 1)}
        >
          Retry
        </button>
      </div>
    );
  }

  const { wallet, totals, rates, earnings, withdrawals } = data;

  if (compact) {
    return (
      <section className="rf-home-earnings">
        <div>
          <small>Today's verified earnings</small>
          <h2>{money(totals.todayPaise)}</h2>
        </div>

        <button className="rf-button" onClick={onOpen}>
          View Earnings
        </button>
      </section>
    );
  }

  return (
    <div className="rf-page">
      <section className="rf-wallet">
        <small>AVAILABLE BALANCE</small>
        <h1>{money(wallet.availablePaise)}</h1>
        <p>Verified delivery earnings</p>

        <div className="rf-wallet-details">
          <div>
            <small>Pending withdrawal</small>
            <strong>{money(wallet.reservedPaise)}</strong>
          </div>

          <div>
            <small>Total withdrawn</small>
            <strong>{money(wallet.totalWithdrawnPaise)}</strong>
          </div>
        </div>

        <button disabled className="rf-withdraw">
          Withdrawal not enabled yet
        </button>

        <small>
          Minimum withdrawal: {money(rates.minimumWithdrawalPaise)}
        </small>
      </section>

      <section className="rf-grid">
        {[
          ["Today", totals.todayPaise],
          ["This week", totals.weekPaise],
          ["This month", totals.monthPaise],
          ["Total earnings", wallet.totalEarnedPaise],
          ["Total tips", totals.tipsPaise],
          ["Incentives", totals.incentivesPaise],
        ].map(([label, value]) => (
          <div className="rf-card" key={label}>
            <small>{label}</small>
            <strong>{money(value)}</strong>
          </div>
        ))}
      </section>

      <section className="rf-card">
        <h3>Your delivery rates</h3>
        <div className="rf-row"><span>Bonus per delivery</span><strong>{money(rates.perDropPaise ?? 0)}</strong></div>
        {rates.dailyTarget > 0 && <div className="rf-row"><span>Today · {totals.todayCount ?? 0} / {rates.dailyTarget} deliveries (IST)</span><strong>Target bonus {money(rates.targetBonusPaise)}</strong></div>}

        <div className="rf-row">
          <span>Base delivery payment</span>
          <strong>{money(rates.basePaise)}</strong>
        </div>

        <div className="rf-row">
          <span>Included distance</span>
          <strong>{rates.baseDistanceMeters / 1000} km</strong>
        </div>

        <div className="rf-row">
          <span>Additional distance / km</span>
          <strong>{money(rates.extraPerKmPaise)}</strong>
        </div>

        <div className="rf-row">
          <span>Customer tips</span>
          <strong>{rates.tipPercent}%</strong>
        </div>

        <div className="rf-row">
          <span>Withdrawal fee</span>
          <strong>{money(rates.withdrawalChargePaise)}</strong>
        </div>
      </section>

      <section className="rf-card">
        <h3>Recent earnings</h3>

        {!earnings.length && (
          <p>No verified earnings recorded yet.</p>
        )}

        {earnings.map(item => (
          <div className="rf-row" key={item._id}>
            <div>
              <b>Delivery earning</b>
              <small style={{display:"block"}}>
                Base {money(item.basePaise)} · Distance {money(item.distancePaise)} · Tip {money(item.tipPaise)}
                {item.incentivePaise > 0 && <> · Bonus {money(item.incentivePaise)}</>}
              </small>
              <small>
                {new Date(item.verifiedAt).toLocaleDateString("en-IN")}
              </small>
            </div>
            <strong>{money(item.totalPaise)}</strong>
          </div>
        ))}
      </section>

      <section className="rf-card">
        <h3>Withdrawal history</h3>

        {!withdrawals.length && (
          <p>No withdrawal requests yet.</p>
        )}

        {withdrawals.map(item => (
          <div className="rf-row" key={item._id}>
            <div>
              <b>{item.method}</b>
              <small>{item.status}</small>
            </div>
            <strong>{money(item.payoutPaise)}</strong>
          </div>
        ))}
      </section>

      <button
        className="rf-button"
        onClick={() => setRevision(v => v + 1)}
      >
        Refresh earnings
      </button>
    </div>
  );
}
