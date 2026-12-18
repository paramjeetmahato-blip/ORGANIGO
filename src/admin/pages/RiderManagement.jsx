import { useCallback, useEffect, useState } from "react";
import API_BASE_URL from "../../services/api";
import { getToken } from "../../utils/auth";

import "../../styles/admin/RiderManagement.css";
import "../../styles/admin/RiderManagement.mobile.css";
import "../../styles/admin/RiderManagement.desktop.css";

const API = `${API_BASE_URL}/api/riders`;

const VEHICLES = [
  ["BIKE", "Motorcycle"],
  ["SCOOTER", "Scooter"],
  ["ELECTRIC_BIKE", "Electric Bike"],
  ["ELECTRIC_SCOOTER", "Electric Scooter"],
  ["CYCLE", "Bicycle"],
  ["E_CYCLE", "E-Cycle"],
  ["OTHER", "Other Vehicle"],
];

const ELECTRIC = [
  "ELECTRIC_BIKE", "ELECTRIC_SCOOTER", "E_CYCLE"
];

const EMPTY_FORM = {
  name: "",
  phone: "",
  password: "",
  branchId: "",
  vehicleType: "BIKE",
  vehicleNumber: "",
  registrationCategory: "REGISTERED",
  drivingLicenceNumber: "",
  drivingLicenceExpiry: "",
};

async function request(path = "", options = {}) {
  const response = await fetch(`${API}${path}`, {
    ...options,
    headers: {
      "Content-Type": "application/json",
      Authorization: `Bearer ${getToken()}`,
      ...options.headers,
    },
  });

  const data = await response.json();

  if (!response.ok || !data.success) {
    throw new Error(data.message || "Request failed.");
  }

  return data;
}

export default function RiderManagement({ onChanged, allowedStores, canRegister = false, monitoring = false }) {
  const [riders, setRiders] = useState([]);
  const [stores, setStores] = useState([]);
  const [form, setForm] = useState(EMPTY_FORM);
  const [showForm, setShowForm] = useState(false);
  const [filter, setFilter] = useState("ALL");
  const [search, setSearch] = useState("");
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [message, setMessage] = useState("");

  const load = useCallback(async () => {
    setLoading(true);
    setError("");

    try {
      const [riderData, storeData] = await Promise.all([
        request(),
        request("/stores"),
      ]);

      if (allowedStores) {
        const ids=new Set(allowedStores.map(s=>s._id));
        storeData.stores=storeData.stores.filter(s=>ids.has(s._id));
        riderData.riders=riderData.riders.filter(r=>ids.has(r.branchId?._id||r.branchId));
      }
      setRiders(riderData.riders);
      setStores(storeData.stores);
      setForm(previous => ({
        ...previous,
        branchId: storeData.stores.length === 1
          ? storeData.stores[0]._id
          : storeData.stores.some(store => store._id === previous.branchId)
            ? previous.branchId : "",
      }));
    } catch (err) {
      setError(err.message);
    } finally {
      setLoading(false);
    }
  }, [allowedStores]);

  useEffect(() => {
    const timer=setTimeout(load,0);
    return ()=>clearTimeout(timer);
  }, [load]);

  const update = (event) => {
    const { name, value } = event.target;

    setForm((previous) => ({
      ...previous,
      [name]: value,
    }));
  };

  const register = async (event) => {
    event.preventDefault();

    if (busy || monitoring || !canRegister) return;

    setBusy(true);
    setError("");
    setMessage("");

    try {
      await request("", {
        method: "POST",
        body: JSON.stringify(form),
      });

      setMessage("Rider registered. Select Pending Approval, then Approve after verification to enable login.");
      setForm({
        ...EMPTY_FORM,
        branchId: stores.length === 1 ? stores[0]._id : "",
      });
      setShowForm(false);

      await load();
      await onChanged?.();
    } catch (err) {
      setError(err.message);
    } finally {
      setBusy(false);
    }
  };

  const changeStatus = async (id, status) => {
    if (busy || (monitoring && status !== "SUSPENDED")) return;

    if (!window.confirm(`Set rider account to ${status}?`)) {
      return;
    }

    setBusy(true);
    setError("");
    setMessage("");

    try {
      const data = await request(`/${id}/status`, {
        method: "PATCH",
        body: JSON.stringify({
          accountStatus: status,
        }),
      });

      setMessage(data.message);

      await load();
      await onChanged?.();
    } catch (err) {
      setError(err.message);
    } finally {
      setBusy(false);
    }
  };

  const isElectric = ELECTRIC.includes(form.vehicleType);

  const requiresLicence = form.vehicleType !== "CYCLE" &&
    (!isElectric || form.registrationCategory === "REGISTERED");

  const selectVehicle = (vehicleType) => {
    setForm(previous => ({
      ...previous,
      vehicleType,
      registrationCategory: vehicleType === "CYCLE"
        ? "EXEMPT"
        : ELECTRIC.includes(vehicleType) ? "" : "REGISTERED",
      vehicleNumber: "",
      drivingLicenceNumber: "",
      drivingLicenceExpiry: "",
    }));
  };

  const counts = {
    ALL: riders.length,
    PENDING: riders.filter(
      (r) => r.accountStatus === "PENDING"
    ).length,
    ACTIVE: riders.filter(
      (r) => r.accountStatus === "ACTIVE"
    ).length,
    ONLINE: riders.filter(
      (r) =>
        r.accountStatus === "ACTIVE" &&
        r.dutyStatus === "ONLINE"
    ).length,
    SUSPENDED: riders.filter(
      (r) => r.accountStatus === "SUSPENDED"
    ).length,
  };

  const labels = {
    ALL: "Total Riders",
    PENDING: "Pending Approval",
    ACTIVE: "Active Riders",
    ONLINE: "On Duty",
    SUSPENDED: "Suspended",
  };

  const visibleRiders = riders.filter((rider) => {
    const matchesFilter =
      filter === "ALL" ||
      (filter === "ONLINE"
        ? rider.accountStatus === "ACTIVE" &&
          rider.dutyStatus === "ONLINE"
        : rider.accountStatus === filter);

    const text = [
      rider.userId?.name,
      rider.userId?.phone,
      rider.riderId,
      rider.branchId?.branchName,
    ].join(" ").toLowerCase();

    return matchesFilter &&
      text.includes(search.toLowerCase());
  });

  return (
    <section className="rm-page">
      <header className="rm-header">
        <div>
          <span className="rm-eyebrow">
            DELIVERY OPERATIONS
          </span>
          <h1>Rider Management</h1>
          <p>{!canRegister || monitoring
      ? "Store admins register riders for their assigned stores."
      : "Manage delivery partners in your authorized stores."}</p>
        </div>

        {canRegister && !monitoring && (
          <button
            className="rm-primary"
            onClick={() => setShowForm(!showForm)}
            disabled={busy || loading || !stores.length}
          >
            {showForm ? "Close Form" : "+ Add New Rider"}
          </button>
        )}
      </header>

      {error && (
        <div className="rm-error" role="alert">{error}</div>
      )}

      {message && (
        <div className="rm-success" role="status">{message}</div>
      )}

      <div className="rm-stats">
        {Object.keys(counts).map((key) => (
          <button
            key={key}
            className={`rm-stat ${filter === key ? "selected" : ""}`}
            onClick={() => setFilter(key)}
          >
            <span>{labels[key]}</span>
            <strong>{loading ? "—" : counts[key]}</strong>
          </button>
        ))}
      </div>

      {canRegister && showForm && !monitoring && (
        <form className="rm-card" onSubmit={register}>
          <h2>Register Delivery Partner</h2>

          {stores.length === 0 && (
            <p className="rm-error">
              No active stores available. Create a store first.
            </p>
          )}

          <div className="rm-form-grid">
            <label>
              Full Name
              <input name="name" value={form.name}
                onChange={update} required minLength={3}
                maxLength={100} />
            </label>

            <label>
              Mobile Number
              <input name="phone" type="tel"
                value={form.phone} onChange={update}
                pattern="[6-9][0-9]{9}" maxLength={10}
                required />
            </label>

            <label>
              Login Password
              <input name="password" type="password"
                value={form.password} onChange={update}
                autoComplete="new-password"
                minLength={8} required />
            </label>

            <label>
              Assigned Store
              <select name="branchId" value={form.branchId}
                onChange={update} required>
                <option value="">Select Store</option>
                {stores.map((store) => (
                  <option key={store._id} value={store._id}>
                    {store.branchName} ({store.branchCode})
                  </option>
                ))}
              </select>
            </label>

          </div>

          <div className="rm-vehicle-section">
            <h3>Select Vehicle Type</h3>

            <div className="rm-vehicle-grid">
              {VEHICLES.map(([value, label]) => (
                <button type="button" key={value}
                  aria-pressed={form.vehicleType === value}
                  className={"rm-vehicle-option " +
                    (form.vehicleType === value ? "selected" : "")}
                  onClick={() => selectVehicle(value)}>
                  {label}
                </button>
              ))}
            </div>

            <div className="rm-form-grid">
              {isElectric && (
                <label>
                  Registration Category
                  <select name="registrationCategory"
                    value={form.registrationCategory}
                    onChange={update} required>
                    <option value="">Select Category</option>
                    <option value="REGISTERED">
                      Registration Required
                    </option>
                    <option value="EXEMPT">
                      Legally Registration Exempt
                    </option>
                  </select>
                </label>
              )}

              {requiresLicence && (
                <>
                  <label>
                    Vehicle Registration Number (RC)
                    <input name="vehicleNumber"
                      value={form.vehicleNumber}
                      onChange={update}
                      maxLength={20} required />
                  </label>

                  <label>
                    Driving Licence Number
                    <input name="drivingLicenceNumber"
                      value={form.drivingLicenceNumber}
                      onChange={update}
                      maxLength={30} required />
                  </label>

                  <label>
                    Driving Licence Expiry
                    <input type="date"
                      name="drivingLicenceExpiry"
                      value={form.drivingLicenceExpiry}
                      onChange={update} required />
                  </label>
                </>
              )}
            </div>
          </div>

          <button className="rm-primary"
            disabled={busy || stores.length === 0}>
            {busy ? "Registering..." : "Register Rider"}
          </button>
        </form>
      )}

      <div className="rm-card">
        <div className="rm-toolbar">
          <h2>{labels[filter]}</h2>

          <input type="search"
            aria-label="Search riders"
            placeholder="Search name, mobile or Rider ID"
            value={search}
            onChange={(e) => setSearch(e.target.value)} />

          <button className="rm-secondary"
            disabled={loading || busy} onClick={load}>
            Refresh
          </button>
        </div>

        {loading ? (
          <p>Loading riders...</p>
        ) : visibleRiders.length === 0 ? (
          <div className="rm-empty">No riders found.</div>
        ) : (
          <div className="rm-table-wrap">
            <table className="rm-table">
              <thead>
                <tr>
                  <th>Delivery Partner</th>
                  <th>Store</th>
                  <th>Vehicle</th>
                  <th>Account</th>
                  <th>Duty</th>
                  <th>Action</th>
                </tr>
              </thead>

              <tbody>
                {visibleRiders.map((rider) => (
                  <tr key={rider._id}>
                    <td>
                      <strong>{rider.userId?.name || "Unavailable"}</strong>
                      <small>{rider.userId?.phone}</small>
                      <small>{rider.riderId}</small>
                    </td>

                    <td>{rider.branchId?.branchName || "Unavailable"}</td>

                    <td>
                      {VEHICLES.find(
                        ([value]) => value === rider.vehicleType
                      )?.[1] || rider.vehicleType}
                      <small>{rider.vehicleNumber}</small>
                    </td>

                    <td>
                      <span className={`rm-badge ${rider.accountStatus.toLowerCase()}`}>
                        {rider.accountStatus}
                      </span>
                    </td>

                    <td>{rider.dutyStatus}</td>

                    <td>
                      <button
                        disabled={busy || (
                          monitoring && rider.accountStatus !== "ACTIVE"
                        )}
                        className={
                          rider.accountStatus === "ACTIVE"
                            ? "rm-danger"
                            : "rm-primary"
                        }
                        onClick={() => changeStatus(
                          rider._id,
                          rider.accountStatus === "ACTIVE"
                            ? "SUSPENDED"
                            : "ACTIVE"
                        )}
                      >
                        {rider.accountStatus === "ACTIVE"
                          ? "Suspend"
                          : rider.accountStatus === "PENDING"
                            ? "Approve"
                            : "Reactivate"}
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </section>
  );
}
