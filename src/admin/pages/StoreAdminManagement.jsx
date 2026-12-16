import { useEffect, useState, useCallback } from "react";
import API_BASE_URL from "../../services/api";
import { getToken } from "../../utils/auth";
import "../../styles/StoreAdminManagement.css";

const API = `${API_BASE_URL}/api/store-admins`;

const initialForm = {
  name: "",
  phone: "",
  password: "",
  branchId: "",
  userId: ""
};

async function request(path = "", method = "GET", body) {
  const response = await fetch(API + path, {
    method,
    headers: {
      Authorization: `Bearer ${getToken()}`,
      "Content-Type": "application/json"
    },
    ...(body ? { body: JSON.stringify(body) } : {})
  });

  const data = await response.json();

  if (!response.ok || !data.success) {
    throw new Error(data.message || "Request failed.");
  }

  return data;
}

export default function StoreAdminManagement() {
  const [members, setMembers] = useState([]);
  const [stores, setStores] = useState([]);
  const [admins, setAdmins] = useState([]);
  const [form, setForm] = useState(initialForm);
  const [mode, setMode] = useState("");
  const [search, setSearch] = useState("");
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [message, setMessage] = useState("");

  const load = useCallback(async () => {
    setLoading(true);
    setError("");

    try {
      const [list, options] = await Promise.all([
        request(),
        request("/options")
      ]);

      setMembers(list.memberships || []);
      setStores(options.stores || []);
      setAdmins(options.admins || []);

      setForm(previous => ({
        ...previous,
        branchId: previous.branchId ||
          (options.stores?.length === 1
            ? options.stores[0]._id : "")
      }));
    } catch (err) {
      setError(err.message);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  function openForm(nextMode) {
    setForm({
      ...initialForm,
      branchId: stores.length === 1 ? stores[0]._id : ""
    });
    setError("");
    setMessage("");
    setMode(nextMode);
  }

  function change(event) {
    const { name, value } = event.target;
    setForm(previous => ({ ...previous, [name]: value }));
  }

  async function submit(event) {
    event.preventDefault();
    if (busy) return;

    setBusy(true);
    setError("");
    setMessage("");

    try {
      const data = mode === "assign"
        ? await request("/assign", "POST", {
            userId: form.userId,
            branchId: form.branchId
          })
        : await request("", "POST", {
            name: form.name.trim(),
            phone: form.phone,
            password: form.password,
            branchId: form.branchId
          });

      setMessage(data.message);
      setMode("");
      setForm(initialForm);
      await load();
    } catch (err) {
      setError(err.message);
    } finally {
      setBusy(false);
    }
  }

  async function updateStatus(member) {
    if (busy) return;

    const status = member.status === "ACTIVE"
      ? "SUSPENDED" : "ACTIVE";

    if (!window.confirm(`${status === "ACTIVE"
      ? "Activate" : "Suspend"} this store membership?`)) return;

    setBusy(true);
    setError("");
    setMessage("");

    try {
      const data = await request(
        `/${member._id}/status`,
        "PATCH",
        { status }
      );

      setMessage(data.message);
      await load();
    } catch (err) {
      setError(err.message);
    } finally {
      setBusy(false);
    }
  }

  const filtered = members.filter(member =>
    [
      member.userId?.name,
      member.userId?.phone,
      member.organizationId?.businessName,
      ...(member.branchIds || []).map(b => b.branchName)
    ].join(" ").toLowerCase().includes(search.toLowerCase())
  );

  return (
    <section className="sam-page">
      <div className="sam-heading">
        <div>
          <h1>Store Admin Management</h1>
          <p>Manage store administrators and store access.</p>
        </div>

        <div className="sam-actions">
          <button disabled={busy || loading}
            onClick={() => openForm("assign")}>
            Assign Existing Admin
          </button>

          <button className="sam-primary"
            disabled={busy || loading}
            onClick={() => openForm("create")}>
            + Add Store Admin
          </button>
        </div>
      </div>

      <div className="sam-stats">
        {[
          ["Total Memberships", members.length],
          ["Active", members.filter(m => m.status === "ACTIVE").length],
          ["Suspended", members.filter(m => m.status === "SUSPENDED").length],
          ["Available Stores", stores.length]
        ].map(([label, value]) => (
          <div className="sam-card" key={label}>
            <span>{label}</span>
            <strong>{value}</strong>
          </div>
        ))}
      </div>

      {error && <div role="alert" className="sam-error">{error}</div>}
      {message && <div role="status" className="sam-success">{message}</div>}

      {mode && (
        <form className="sam-form" onSubmit={submit}>
          <h2>{mode === "create"
            ? "Register Store Admin"
            : "Assign Existing Admin"}</h2>

          <div className="sam-fields">
            {mode === "create" ? (
              <>
                <label>Full Name
                  <input name="name" value={form.name}
                    onChange={change} required minLength={3}
                    maxLength={100} />
                </label>

                <label>Mobile Number
                  <input name="phone" value={form.phone}
                    onChange={change} required
                    inputMode="numeric"
                    pattern="[6-9][0-9]{9}" maxLength={10} />
                </label>

                <label>Initial Password
                  <input name="password" type="password"
                    value={form.password} onChange={change}
                    autoComplete="new-password"
                    required minLength={12} maxLength={72} />
                </label>
              </>
            ) : (
              <label>Existing Admin
                <select name="userId" value={form.userId}
                  onChange={change} required>
                  <option value="">Select admin</option>
                  {admins.map(admin => (
                    <option key={admin._id} value={admin._id}>
                      {admin.name} - {admin.phone}
                    </option>
                  ))}
                </select>
              </label>
            )}

            <label>Assigned Store
              <select name="branchId" value={form.branchId}
                onChange={change} required>
                <option value="">Select store</option>
                {stores.map(store => (
                  <option key={store._id} value={store._id}>
                    {store.branchName} - {store.branchCode}
                  </option>
                ))}
              </select>
            </label>

            <label>Role
              <input value="Store Manager" readOnly />
            </label>
          </div>

          <p className="sam-note">
            Access is limited to the assigned store for
            supported store-scoped operations.
          </p>

          <div className="sam-actions">
            <button type="button" disabled={busy}
              onClick={() => {
                setMode("");
                setForm(initialForm);
              }}>
              Cancel
            </button>

            <button className="sam-primary"
              disabled={busy || !stores.length}>
              {busy ? "Saving..." : "Save Store Admin"}
            </button>
          </div>
        </form>
      )}

      <div className="sam-table-card">
        <div className="sam-toolbar">
          <input placeholder="Search name, mobile or store"
            aria-label="Search store administrators"
            value={search}
            onChange={e => setSearch(e.target.value)} />

          <button onClick={load} disabled={loading || busy}>
            Refresh
          </button>
        </div>

        <div className="sam-table-scroll">
          <table>
            <thead>
              <tr>
                <th>Administrator</th>
                <th>Mobile</th>
                <th>Organization</th>
                <th>Assigned Store</th>
                <th>Status</th>
                <th>Action</th>
              </tr>
            </thead>

            <tbody>
              {filtered.map(member => (
                <tr key={member._id}>
                  <td>{member.userId?.name || "Unavailable"}</td>
                  <td>{member.userId?.phone || "-"}</td>
                  <td>{member.organizationId?.businessName || "-"}</td>
                  <td>{member.branchIds?.map(b =>
                    b.branchName).join(", ") || "-"}</td>
                  <td>
                    <span className={`sam-status ${member.status.toLowerCase()}`}>
                      {member.status}
                    </span>
                  </td>
                  <td>
                    <button disabled={busy}
                      onClick={() => updateStatus(member)}>
                      {member.status === "ACTIVE"
                        ? "Suspend" : "Activate"}
                    </button>
                  </td>
                </tr>
              ))}

              {!filtered.length && (
                <tr>
                  <td colSpan={6} className="sam-empty">
                    {loading ? "Loading..." : "No store admins found."}
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      </div>
    </section>
  );
}
