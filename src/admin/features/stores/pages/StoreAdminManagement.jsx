import {useNavigate} from "react-router-dom";
import {vendorTypes} from "../../../utils/vendorTypes.mjs";
import { request } from "../services/storeAdminApi";
import MapAccess from "../../../../components/MapAccess";
import { useEffect, useState, useCallback } from "react";


import { fullStorePermissions } from "../../../utils/fullStoreAccess.mjs";
import {
  managementModes,
  managementModeLabel
} from "../../../utils/storeManagement.mjs";
import {
  rolePermissionOptions,
  editablePermissions
} from "../../../utils/permissionEditor.mjs";
import "../styles/StoreAdminManagement.css";



const initialForm = {
  membershipId: "",
  role: "STORE_MANAGER",
  permissionMode: "DEFAULT",
  permissions: [],
  name: "",
  phone: "",
  password: "",
  branchId: "",
  userId: "", secret: "", otp: ""
};

export default function StoreAdminManagement() {
  const navigate=useNavigate();
  const [organizations, setOrganizations] = useState([]);
  const [members, setMembers] = useState([]);
  const [stores, setStores] = useState([]);
  const [admins, setAdmins] = useState([]);
  const [employeeRoles, setEmployeeRoles] = useState([]);
  const [availablePermissions, setAvailablePermissions] = useState([]);
  const [form, setForm] = useState(initialForm);
  const [pickup,setPickup]=useState(null);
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

      setOrganizations(options.organizations || []);
      setMembers(list.memberships || []);
      setStores(options.stores || []);
      setAdmins(options.admins || []);
      setEmployeeRoles(options.employeeRoles || []);
      setAvailablePermissions(options.availablePermissions || []);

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
    const timer = setTimeout(load, 0);
    return () => clearTimeout(timer);
  }, [load]);

  const addingStore = ["partner","own","franchise"].includes(mode);
  const zoneStore = stores.find(store => store._id === form.branchId);
  const existingMembership = mode === "assign" && zoneStore
    ? members.find(member =>
        String(member.userId?._id || member.userId) === String(form.userId) &&
        String(member.organizationId?._id || member.organizationId) ===
          String(zoneStore.organizationId?._id || zoneStore.organizationId)
      )
    : null;

  const canConfigurePermissions =
    ["create", "edit"].includes(mode) ||
    (mode === "assign" && !!form.userId &&
      !!form.branchId && !existingMembership);

  function openForm(nextMode, branchId) {
    setPickup(null);
    const secret = nextMode === "create" ? Array.from(crypto.getRandomValues(new Uint8Array(32)),
      byte => "ABCDEFGHIJKLMNOPQRSTUVWXYZ234567"[byte & 31]).join("") : "";
    setForm({
      ...initialForm,
      secret, branchId: branchId || (stores.length === 1 ? stores[0]._id : "")
    });
    setError("");
    setMessage("");
    setMode(nextMode);
  }

  function editPermissions(member) {
    setForm({
      ...initialForm,
      membershipId: member._id,
      name: member.userId?.name || "Employee",
      role: member.role,
      permissionMode: member.permissionMode || "DEFAULT",
      permissions: editablePermissions(
        member.role,
        member.permissions || [],
        availablePermissions
      )
    });

    setError("");
    setMessage("");
    setMode("edit");

    window.scrollTo({ top: 0, behavior: "smooth" });
  }

  function change(event) {
    const { name, value } = event.target;
    setForm(previous => {
      if (name === "role") {
        return {
          ...previous,
          role: value,
          permissionMode: value === "CUSTOM" ? "CUSTOM" : "DEFAULT",
          permissions: []
        };
      }

      return { ...previous, [name]: value };
    });
  }

  const defaultPermissions =
    employeeRoles.find(role => role.value === form.role)
      ?.defaultPermissions || [];

  const allowedPermissions =
    rolePermissionOptions(form.role,availablePermissions);

  function togglePermission(permission) {
    if (!allowedPermissions.includes(permission)) return;

    setForm(previous => ({
      ...previous,
      permissions: previous.permissions.includes(permission)
        ? previous.permissions.filter(p => p !== permission)
        : [...previous.permissions, permission]
    }));
  }

  function changePermissionMode(permissionMode) {
    setForm(previous => ({
      ...previous,
      permissionMode,
      permissions: permissionMode === previous.permissionMode
        ? previous.permissions
        : permissionMode === "CUSTOM"
          ? [...new Set([...defaultPermissions, ...previous.permissions])]
              .filter(p => allowedPermissions.includes(p))
          : []
    }));
  }

  function applyFullStoreAccess() {
    if (busy || !canConfigurePermissions) return;

    if (!employeeRoles.some(
      role => role.value === "STORE_MANAGER"
    )) return;

    if (!window.confirm(
      "Grant full daily store operations access, including accounts and COD collection? This does not grant platform or organization administration access."
    )) return;

    setForm(previous => ({
      ...previous,
      role: "STORE_MANAGER",
      permissionMode: "CUSTOM",
      permissions: fullStorePermissions(availablePermissions)
    }));
  }

  async function submit(event) {
    event.preventDefault();
    if (busy) return;

    if (canConfigurePermissions &&
        form.permissionMode === "CUSTOM" &&
        !form.permissions.length) {
      setError("Select at least one employee permission.");
      return;
    }

    setBusy(true);
    setError("");
    setMessage("");

    try {
      if (mode === "edit") {
        if (!window.confirm(
          "Update permissions for all stores assigned to this membership?"
        )) return;

        const data = await request(
          "/" + form.membershipId + "/permissions",
          "PATCH",
          {
            role: form.role,
            permissionMode: form.permissionMode,
            permissions: form.permissions
          }
        );

        setMode("");
        setForm(initialForm);
        setMessage(data.message);
        await load();
        return;
      }

      if (mode === "zone") {
        const fields = new FormData(event.currentTarget);
        const data = await request("/"+form.branchId+"/delivery","PATCH",{
          enabled:fields.has("enabled"),latitude:Number(fields.get("latitude")),
          longitude:Number(fields.get("longitude")),radius:Number(fields.get("radius"))
        });
        setMode(""); setMessage(data.message); await load(); return;
      }
      if (addingStore) {
        const data = await request("/partner", "POST", Object.fromEntries(new FormData(event.currentTarget)));
        await load();
        openForm(admins.length ? "assign" : "create", data.branchId);
        setMessage(data.message);
        return;
      }
      const data = mode === "assign"
        ? await request("/assign", "POST", {
            userId: form.userId,
            branchId: form.branchId,
            ...(!existingMembership ? {
              role: form.role,
              permissionMode: form.permissionMode,
              permissions: form.permissions
            } : {})
          })
        : await request("", "POST", {
            name: form.name.trim(),
            phone: form.phone,
            password: form.password, secret: form.secret, otp: form.otp,
            branchId: form.branchId,
            role: form.role,
            permissionMode: form.permissionMode,
            permissions: form.permissions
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

  async function updateManagementMode(store,managementMode) {
    if (busy || loading) return;

    if (managementMode === (store.managementMode || "TEAM")) {
      return;
    }

    if (!window.confirm(
      "Change management mode for " + store.branchName +
      "? Existing employee permissions will remain unchanged."
    )) return;

    setBusy(true);
    setError("");
    setMessage("");

    try {
      const data = await request(
        "/" + store._id + "/management-mode",
        "PATCH",
        { managementMode }
      );

      setMessage(data.message);
      await load();

    } catch (error) {
      setError(error.message);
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
          <h1>Stores & Admins</h1>
          <p>Add partner locations and manage who runs each store.</p>
        </div>

        <div className="sam-actions">
          <button disabled={busy || loading} onClick={() => openForm("own")}>+ Own Store</button>
          <button disabled={busy || loading} onClick={() => openForm("franchise")}>+ Franchise</button>
          <button disabled={busy || loading} onClick={() => navigate("/super-admin/vendors?add=1")}>+ Add vendor</button>
          <button disabled={busy || loading || !admins.length || !stores.length}
            onClick={() => openForm("assign")}>
            Assign Existing Admin
          </button>

          <button className="sam-primary"
            disabled={busy || loading || !stores.length}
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

      {!loading && !error && !mode && (
        <section className="sam-card">
          <strong>Active admin accounts ({admins.length})</strong>
          {admins.map(admin => <div key={admin._id}>
            {admin.name} · •••• {admin.phone.slice(-4)}
          </div>)}
          {!stores.length && <p>Add your own store or a partner store first. Then assign an existing admin or create a new one.</p>}
        </section>
      )}
      {addingStore && (
        <form className="sam-form" onSubmit={submit}>
          <h2>{mode === "own" ? "Add your own store" : mode === "franchise" ? "Add a franchise" : "Add a partner store"}</h2>
          <input type="hidden" name="branchType" value={mode.toUpperCase()} />
          <p className="sam-note">Choose an approved business or approve a new one. This does not publish a customer catalogue.</p>
          <div className="sam-fields">
            <label>Business
              <select name="organizationId" required defaultValue="">
                <option value="">Select business</option>
                <option value="new">Approve as a new business</option>
                {organizations.map(org => <option key={org._id} value={org._id}>{org.businessName} · {org.organizationCode}</option>)}
              </select>
            </label>
            {mode==="partner"&&<>
              <label>Vendor type<select name="vendorCategory" required defaultValue="">
                <option value="">Choose type</option>
                {Object.entries(vendorTypes).map(([key,value])=><option key={key} value={key}>{value}</option>)}
              </select></label>
              <label>Commission (%) on discounted items<input type="number" name="commission" required min="0" max="100" step="0.01" placeholder="Enter agreed rate"/></label>
            </>}
            <label>Store name<input name="branchName" minLength={2} maxLength={90} required /></label>

            <label>Store Management Mode
              <select name="managementMode" defaultValue="TEAM" required>
                {managementModes.map(item =>
                  <option key={item.value} value={item.value}>
                    {item.label}
                  </option>
                )}
              </select>
            </label>

            <p className="sam-note">
              Small stores can choose Single Person Management.
              Employee permissions must be assigned separately.
            </p>
            <label>Unique store code<input name="branchCode" placeholder="CHAIBASA_02" pattern="[a-zA-Z0-9_\-]{2,30}" required /></label>
            <label>Store mobile<input name="phone" inputMode="numeric" pattern="[6-9][0-9]{9}" required /></label>
            <label>Street address<input name="addressLine" minLength={2} maxLength={180} required /></label>
            <label>City<input name="city" minLength={2} maxLength={80} required /></label>
            <label>State<input name="state" minLength={2} maxLength={60} required /></label>
            <label>PIN code<input name="pincode" inputMode="numeric" pattern="[1-9][0-9]{5}" required /></label>
          </div>
          <div className="sam-actions">
            <button type="button" disabled={busy} onClick={() => setMode("")}>Cancel</button>
            <button className="sam-primary" disabled={busy}>{busy ? "Saving…" : "Save store"}</button>
          </div>
        </form>
      )}
      {!mode && !!stores.length && <section className="sam-stores" aria-label="Active stores">
        {stores.map(store => <article key={store._id}>
          <small>{store.branchType} · {store.branchCode}</small>
          <strong>{store.branchName}</strong>

          <div className="sam-management-mode">
            <small>Management mode</small>

            <span>
              {managementModeLabel(store.managementMode)}
            </span>

            <select
              aria-label={"Management mode for " + store.branchName}
              value={store.managementMode || "TEAM"}
              disabled={busy || loading}
              onChange={event =>
                updateManagementMode(store,event.target.value)
              }
            >
              {managementModes.map(item =>
                <option key={item.value} value={item.value}>
                  {item.label}
                </option>
              )}
            </select>
          </div>
          <span>{store.address?.city} · {members.filter(m => m.status === "ACTIVE" && m.branchIds.some(b => b._id === store._id)).length} active memberships</span>
          <div className="sam-actions">
            <button disabled={busy} onClick={() => openForm("zone",store._id)}>{store.marketplaceEnabled ? "Delivery on · Edit" : "Set delivery zone"}</button>
            <button disabled={busy} onClick={() => openForm("create",store._id)}>New admin</button>
            {!!admins.length && <button disabled={busy} onClick={() => openForm("assign",store._id)}>Assign existing</button>}
          </div>
        </article>)}
      </section>}
      {mode === "zone" && zoneStore && (
        <form className="sam-form" onSubmit={submit}>
          <h2>{zoneStore.branchName} · {zoneStore.address?.city}</h2>
          <p className="sam-note">Enter the pickup pin. Enabling delivery activates online selling for this business and lists stocked items within this radius. Existing orders are unaffected.</p>
          <div className="sam-fields">
            <label>Latitude<input type="number" name="latitude" step="any" min="-90" max="90" onChange={e=>setPickup({...zoneStore.location,...pickup,latitude:e.target.value})} defaultValue={zoneStore.location?.latitude} required /></label>
            <label>Longitude<input type="number" name="longitude" step="any" min="-180" max="180" onChange={e=>setPickup({...zoneStore.location,...pickup,longitude:e.target.value})} defaultValue={zoneStore.location?.longitude} required /></label>
            <label>Radius (km)<input type="number" name="radius" min="0.1" max="100" step="0.1" defaultValue={zoneStore.deliveryRadiusKm} required /></label>
          </div>
          <MapAccess point={pickup || zoneStore.location}>Check pickup pin on Google Maps</MapAccess>
            <label><input type="checkbox" name="enabled" defaultChecked={zoneStore.marketplaceEnabled} style={{width:"auto"}} /> Enable marketplace delivery</label>
          <div className="sam-actions"><button type="button" disabled={busy} onClick={()=>setMode("")}>Cancel</button>
            <button className="sam-primary" disabled={busy}>Save delivery zone</button></div>
        </form>
      )}
      {["create", "assign", "edit"].includes(mode) && (
        <form className="sam-form" onSubmit={submit}>
          <h2>{mode === "create"
            ? "Register Store Admin"
            : mode === "edit"
              ? "Edit Employee Permissions"
              : "Assign Existing Admin"}</h2>

          <div className="sam-fields">
            {mode === "edit" ? (
              <label>Employee
                <input value={form.name} readOnly />
              </label>
            ) : mode === "create" ? (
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

            {mode !== "edit" && <label>Assigned Store
              <select name="branchId" value={form.branchId}
                onChange={change} required>
                <option value="">Select store</option>
                {stores.map(store => (
                  <option key={store._id} value={store._id}>
                    {store.branchName} - {store.branchCode}
                  </option>
                ))}
              </select>
            </label>}

            {canConfigurePermissions && <label>Employee Role
              <select name="role" value={form.role}
                onChange={change} required>
                {employeeRoles.map(role => (
                  <option key={role.value} value={role.value}>
                    {role.label}
                  </option>
                ))}
              </select>
            </label>}
          </div>

          {canConfigurePermissions && (
            <fieldset className="sam-permission-panel">
              <legend>Employee Access & Permissions</legend>

              <div className="sam-full-store-access">
                <strong>Full Store Access</strong>
                <p>
                  Suitable for a small store owner or trusted
                  manager handling daily operations alone.
                </p>

                <button
                  type="button"
                  disabled={busy || !availablePermissions.length}
                  onClick={applyFullStoreAccess}
                >
                  Apply Full Store Access
                </button>

                <small>
                  Review and save permissions to activate.
                  No platform administration access is granted.
                </small>
              </div>

              <p className="sam-permission-description">
                {form.role === "PACKING_STAFF"
                  ? "Packing Staff can only access the Packing Desk. Legacy unrelated permissions are excluded. Select the required packing permissions before saving."
                  : "Control which features this employee can access."}
              </p>

              <div className="sam-permission-modes">
                <button type="button"
                  disabled={form.role === "CUSTOM"}
                  className={form.permissionMode === "DEFAULT"
                    ? "selected" : ""}
                  onClick={() => changePermissionMode("DEFAULT")}>
                  Default Permissions
                </button>

                <button type="button"
                  className={form.permissionMode === "CUSTOM"
                    ? "selected" : ""}
                  onClick={() => changePermissionMode("CUSTOM")}>
                  Custom Permissions
                </button>
              </div>

              <div className="sam-permission-grid">
                {allowedPermissions.map(permission => (
                  <label key={permission}
                    className="sam-permission-item">
                    <input type="checkbox"
                      disabled={form.permissionMode === "DEFAULT"}
                      checked={form.permissionMode === "DEFAULT"
                        ? [...defaultPermissions, ...form.permissions].includes(permission)
                        : form.permissions.includes(permission)}
                      onChange={() => togglePermission(permission)}
                    />
                    <span>
                      {permission.toLowerCase().split("_")
                        .map(word => word.charAt(0).toUpperCase()
                          + word.slice(1)).join(" ")}
                    </span>
                  </label>
                ))}
              </div>

              <p className="sam-permission-count">
                {form.permissionMode === "DEFAULT"
                  ? new Set([...defaultPermissions, ...form.permissions]).size
                  : form.permissions.length} permissions selected
              </p>
            </fieldset>
          )}

          {mode === "assign" && existingMembership && (
            <div className="sam-permission-panel">
              <strong>Existing Employee Access</strong>
              <p>
                Role: {employeeRoles.find(
                  role => role.value === existingMembership.role
                )?.label || existingMembership.role}
              </p>
              <p className="sam-note">
                This employee already belongs to this organization.
                Existing permissions will be preserved.
                Use Edit Permissions to change their access.
              </p>
            </div>
          )}

          {mode === "create" && <fieldset className="sam-enroll">
            <legend>Google Authenticator</legend>
            <p>Have the new admin enter this time-based key privately on their phone. Save only after confirming the code.</p>
            <details><summary>Show setup key</summary><code>{form.secret}</code></details>
            <label>Current six-digit code
              <input required name="otp" value={form.otp} onChange={change} pattern="[0-9]{6}" inputMode="numeric" maxLength={6} autoComplete="off" />
            </label>
          </fieldset>}
          <p className="sam-note">
            {mode === "edit"
              ? "Permission changes apply to all stores assigned to this membership."
              : "Access is limited to the assigned store for supported store-scoped operations."}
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
              disabled={busy || (mode !== "edit" && !stores.length)}>
              {busy ? "Saving..." : mode === "edit"
                ? "Update Permissions" : "Save Store Admin"}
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
                <th>Employee Role</th>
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
                    {employeeRoles.find(r => r.value === member.role)?.label
                      || member.role}
                  </td>
                  <td>
                    <span className={`sam-status ${member.status.toLowerCase()}`}>
                      {member.status}
                    </span>
                  </td>
                  <td>
                    <button disabled={busy}
                      onClick={() => editPermissions(member)}>
                      Edit Permissions
                    </button>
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
                  <td colSpan={7} className="sam-empty">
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
