import { useRequestIdentity } from "../hooks/useRequestIdentity";
import { useEffect, useState } from "react";
import API_BASE_URL from "../../services/api";
import { imageLibraryRequest } from "../../services/productImageApi";
import { compressProductImage } from "../../utils/compressProductImage";

import "../../styles/admin/ProductImageLibrary.css";
import BulkProductImages from "./BulkProductImages";
import MediaLibrary from "../features/media/pages/MediaLibrary";
import MediaPicker from "../features/media/components/MediaPicker";

const departments=["Fresh","Kitchen","Mart","Unassigned"];
const mediaTypes=["Product","Category","Banner","Restaurant cover"];
const emptyForm = () => ({
  department:"Unassigned",mediaType:"Product",
  name: "",
  aliases: "",
  allowQuantityMatch: false,
  categoryId: "",
  subCategoryId: "",
  images: []
});

const parentId = category =>
  String(category.parentCategory?._id || category.parentCategory || "");

export default function ProductImageLibrary() {
  const [view,setView]=useState("assets");
  return <><div className="cm-tabs" role="tablist" aria-label="Media library"><button type="button" role="tab" aria-selected={view==="assets"} onClick={()=>setView("assets")}>Central assets</button><button type="button" role="tab" aria-selected={view==="sets"} onClick={()=>setView("sets")}>Catalogue image sets</button></div><MediaLibraryPanel view={view}/></>;
}
function MediaLibraryPanel({view}){return <><div hidden={view!=="assets"}>{view==="assets"&&<MediaLibrary/>}</div><div hidden={view!=="sets"}><CatalogueImageSets/></div></>;}
function CatalogueImageSets() {
  const [showPicker,setShowPicker]=useState(false);
  const [audit,setAudit]=useState(null);
  async function checkCatalog(){
    setAudit({loading:true});
    try{
      const {counts}=await imageLibraryRequest("/audit");
      setAudit({counts});
    }catch(error){setAudit({error:error.message})}
  }
  const [frame,setFrame]=useState("auto");
  const [showBulk, setShowBulk] = useState(false);
  const [listResult, setListResult] = useState(null);
  const [categories, setCategories] = useState([]);
  const [form, setForm] = useState(emptyForm);
  const [editing, setEditing] = useState(null);
  const [showForm, setShowForm] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [success, setSuccess] = useState("");
  const [page, setPage] = useState(1);
  const [statusFilter, setStatusFilter] = useState("");
  const [debouncedSearch, setDebouncedSearch] = useState("");
  const [search, setSearch] = useState("");
  const [department,setDepartment]=useState("");
  const [mediaType,setMediaType]=useState("");
  const [categoryFilter, setCategoryFilter] = useState("");
  const [revision, setRevision] = useState(0);

  const requestKey = useRequestIdentity([
    page, revision, debouncedSearch,
    categoryFilter, department, mediaType, statusFilter
  ]);

  const currentList =
    listResult?.key === requestKey
      ? listResult
      : null;

  const products = currentList?.products ?? [];
  const total = currentList?.total ?? 0;
  const activeTotal = currentList?.activeTotal ?? 0;
  const pages = currentList?.pages ?? 0;
  const listError = currentList?.error ?? "";

  const loading =
    !currentList || search.trim() !== debouncedSearch;

  const roots = categories.filter(c => !parentId(c));
  const children = categories.filter(
    c => parentId(c) === form.categoryId
  );

  useEffect(() => {
    const controller = new AbortController();

    fetch(API_BASE_URL + "/api/categories", {
      signal: controller.signal
    })
      .then(response => {
        if (!response.ok) throw new Error("Category loading failed.");
        return response.json();
      })
      .then(data => setCategories(data.categories || []))
      .catch(error => {
        if (error.name !== "AbortError") {
          setError(error.message);
        }
      });

    return () => controller.abort();
  }, []);

  useEffect(() => {
    const controller = new AbortController();

    const params = new URLSearchParams({
      page: String(page),
      search: debouncedSearch,
      categoryId: categoryFilter,department,mediaType,
      status: statusFilter
    });

    imageLibraryRequest("?" + params.toString(), {
      signal: controller.signal
    })
      .then(data => {
        if (controller.signal.aborted) return;

        setListResult({
          key: requestKey,
          products: data.products || [],
          total: data.libraryTotal || 0,
          activeTotal: data.activeTotal || 0,
          pages: data.pages || 0,
          error: ""
        });
      })
      .catch(error => {
        if (controller.signal.aborted) return;

        setListResult({
          key: requestKey,
          products: [],
          total: 0,
          activeTotal: 0,
          pages: 0,
          error: error.message || "Unable to load image library."
        });
      });

    return () => controller.abort();
  }, [page, debouncedSearch, categoryFilter, department, mediaType, statusFilter, requestKey]);

  useEffect(() => {
    const timer = setTimeout(() => {
      setPage(1);
      setDebouncedSearch(search.trim());
    }, 350);

    return () => clearTimeout(timer);
  }, [search]);

  function update(name, value) {
    setForm(previous => ({
      ...previous,
      [name]: value,
      ...(name === "categoryId" ? { subCategoryId: "" } : {})
    }));
  }

  function openNew() {
    setForm({...emptyForm(),department:department||"Unassigned",mediaType:mediaType||"Product"});
    setEditing(null);
    setError("");
    setSuccess("");
    setShowPicker(false);
    setShowForm(true);
  }

  async function openEdit(id) {
    setBusy(true);
    setError("");
    setSuccess("");

    try {
      const data = await imageLibraryRequest("/" + id);
      const product = data.product;

      setForm({
        department:product.department||"Unassigned",mediaType:product.mediaType||"Product",
        name: product.name || "",
        aliases: (product.aliases || []).join(", "),
        allowQuantityMatch: product.allowQuantityMatch === true,
        categoryId: product.categoryId || "",
        subCategoryId: product.subCategoryId || "",
        images: product.images || []
      });

      setEditing(id);
      setShowForm(true);
    } catch (error) {
      setError(error.message);
    } finally {
      setBusy(false);
    }
  }

  async function upload(event,replace=null) {
    const files = Array.from(event.target.files || []);
    event.target.value = "";

    if (!files.length || busy) return;

    if (replace===null && files.length + form.images.length > 4) {
      setError("Maximum four images allowed.");
      return;
    }

    setBusy(true);
    setError("");

    try {
      const images = [];

      for (const file of files) {
        const mode=frame==="auto"? (["Banner","Restaurant cover"].includes(form.mediaType)?"original":"fit"):frame;
        images.push(await compressProductImage(file,mode));
      }

      const next=[...form.images];
      if(replace===null)next.push(...images);
      else next[replace]=images[0];
      if(new Set(next).size!==next.length)throw Error("Duplicate photo. Choose a different image.");
      update("images",next);
    } catch (error) {
      setError(error.message);
    } finally {
      setBusy(false);
    }
  }

  function makePrimary(index) {
    update("images", [
      form.images[index],
      ...form.images.filter((_, i) => i !== index)
    ]);
  }

  async function save(event) {
    event.preventDefault();

    if (busy) return;

    if (!form.name.trim() || !form.images.length) {
      setError("Product name and at least one image are required.");
      return;
    }

    setBusy(true);
    setError("");
    setSuccess("");

    try {
      await imageLibraryRequest(editing ? "/" + editing : "", {
        method: editing ? "PUT" : "POST",
        body: {
          ...form,
          name: form.name.trim(),
          aliases: form.aliases.split(",")
            .map(value => value.trim())
            .filter(Boolean),
          categoryId: form.categoryId || null,
          subCategoryId: form.subCategoryId || null
        }
      });

      setSuccess(editing ? "Product updated." : "Product added.");
      setShowForm(false);
      setEditing(null);
      setForm(emptyForm());
      setPage(1);
      setRevision(value => value + 1);
    } catch (error) {
      setError(error.message);
    } finally {
      setBusy(false);
    }
  }

  async function toggleStatus(product) {
    setBusy(true);
    setError("");

    try {
      await imageLibraryRequest("/" + product._id + "/status", {
        method: "PATCH",
        body: { isActive: !product.isActive }
      });

      setRevision(value => value + 1);
    } catch (error) {
      setError(error.message);
    } finally {
      setBusy(false);
    }
  }

  const visible = products;

  return (
    <div className="pil-page">
      <header className="pil-heading">
        <div>
          <h1>Media & Image Library</h1>
          <p>Organise photos by department and use. Only product photos match catalogue items.</p>
        </div>

        <button className="pil-primary" disabled={busy || showBulk}
          onClick={openNew}>
          + Add images
        </button>
      </header>

      <div className="pil-bulk-toolbar">
        <button className="pil-primary" disabled={audit?.loading} onClick={checkCatalog}>
          {audit?.loading?"Checking catalogue…":"Check migration readiness"}
        </button>
        <button className="pil-primary"
          disabled={busy || showForm}
          onClick={() => setShowBulk(value => !value)}>
          {showBulk ? "Close bulk import" : "Bulk import product photos"}
        </button>
      </div>

      {audit?.error && <p role="alert">{audit.error}</p>}
      {audit?.counts && <section className="pil-panel" aria-live="polite">
        <h2>Catalogue review</h2>
        <p>All stores, including inactive listings. Counts can overlap. No records changed.</p>
        <dl className="pil-audit">{Object.entries({legacy:"Unreviewed global products",variants:"Products with variants",missing:"Missing photo and link",broken:"Invalid or inactive links",unassigned:"Unassigned image sets"}).map(([key,label])=>
          <div key={key}><dt>{label}</dt><dd>{audit.counts[key]}</dd></div>)}</dl>
      </section>}
      {showBulk && (
        <BulkProductImages
          categories={categories}
          onImported={() => {
            setPage(1);
            setRevision(value => value + 1);
          }}
        />
      )}

      <div className="pil-stats">
        <div><span>Library products</span><strong>{total}</strong></div>
        <div><span>Photos per product</span><strong>1–4</strong></div>
        <div><span>Active products</span><strong>{activeTotal}</strong></div>
      </div>

      {error && <p className="pil-error" role="alert">{error}</p>}
      {success && <p className="pil-success" role="status">{success}</p>}

      {showForm && (
        <form className="pil-panel" onSubmit={save}>
          <h2>{editing ? "Edit images" : "Add images"}</h2>

          <fieldset disabled={busy}>
            <div className="pil-fields">
              <label>
                Department
                <select value={form.department} onChange={e=>update("department",e.target.value)}>
                  {departments.map(d=><option key={d}>{d}</option>)}
                </select>
              </label>
              <label>Image use
                <select disabled={Boolean(editing)} value={form.mediaType} onChange={e=>update("mediaType",e.target.value)}>
                  {mediaTypes.map(t=><option key={t}>{t}</option>)}
                </select>
              </label>
              <label>
                Image set name
                <input required maxLength={150}
                  value={form.name}
                  placeholder="Fresh Apple"
                  onChange={e => update("name", e.target.value)} />
              </label>

              <label>
                Alternate names
                <input value={form.aliases}
                  placeholder="Apple, Seb, सेब"
                  onChange={e => update("aliases", e.target.value)} />
                <small>Separate each name with a comma.</small>
              </label>

              <label>
                Category
                <select value={form.categoryId}
                  onChange={e => update("categoryId", e.target.value)}>
                  <option value="">Select category</option>
                  {roots.map(c => (
                    <option key={c._id} value={c._id}>{c.name}</option>
                  ))}
                </select>
              </label>

              <label>
                Subcategory
                <select value={form.subCategoryId}
                  onChange={e => update("subCategoryId", e.target.value)}>
                  <option value="">Select subcategory</option>
                  {children.map(c => (
                    <option key={c._id} value={c._id}>{c.name}</option>
                  ))}
                </select>
              </label>
            </div>

            <label className="pil-quantity-option">
              <input type="checkbox"
                checked={form.allowQuantityMatch}
                onChange={e =>
                  update("allowQuantityMatch", e.target.checked)
                } />
              <span>
                Match different quantities
                <small>
                  Enable for loose fruits and vegetables.
                  Disable for branded packaging.
                </small>
              </span>
            </label>

            <div className="pil-gallery-title">
              <label>New uploads
                <select value={frame} onChange={e=>setFrame(e.target.value)}>
                  <option value="auto">Auto framing</option>
                  <option value="fit">Fit square</option>
                  <option value="crop">Centre crop</option>
                  <option value="original">Original ratio</option>
                </select>
              </label>
              <span>{form.images.length}/4</span>
            </div>

            <div className="pil-gallery">
              {form.images.map((src, index) => (
                <div className="pil-photo" key={src}>
                  <img src={src} alt={"Product photo " + (index + 1)}
                    referrerPolicy="no-referrer" />
                  <strong>{index === 0 ? "Primary" : "Photo " + (index + 1)}</strong>

                  <label className="pil-replace">Replace
                    <input type="file" aria-label={"Replace photo "+(index+1)} accept="image/jpeg,image/webp,image/png" onChange={e=>upload(e,index)}/>
                  </label>
                  {index !== 0 && (
                    <button type="button"
                      onClick={() => makePrimary(index)}>
                      Make primary
                    </button>
                  )}

                  <button type="button"
                    onClick={() => update("images",
                      form.images.filter((_, i) => i !== index))}>
                    Remove
                  </button>
                </div>
              ))}

              {form.images.length < 4 && (
                <label className="pil-upload">
                  <span>+</span>
                  Upload photos
                  <input type="file" multiple
                    accept="image/jpeg,image/png,image/webp"
                    onChange={upload} />
                </label>
              )}
            </div>

            {form.images.length < 4 && <button type="button" className="pil-primary" onClick={()=>setShowPicker(v=>!v)}>Choose existing media</button>}
            {showPicker && form.images.length < 4 && <MediaPicker excluded={form.images} onClose={()=>setShowPicker(false)} onSelect={url=>{setForm(old=>old.images.includes(url)||old.images.length>=4?old:{...old,images:[...old.images,url]});setShowPicker(false);}}/>}
            <small>New uploads are automatically compressed to WebP.</small>

            <div className="pil-actions">
              <button type="button" onClick={() => setShowForm(false)}>
                Cancel
              </button>
              <button className="pil-primary" type="submit">
                {busy ? "Processing..." : "Save product images"}
              </button>
            </div>
          </fieldset>
        </form>
      )}

      <section className="pil-panel">
        <div className="pil-segments" role="group" aria-label="Filter by department">
          {["",...departments].map(d=><button key={d} type="button" aria-pressed={department===d}
            onClick={()=>{setPage(1);setDepartment(d)}}>{d||"All images"}</button>)}
          <select aria-label="Filter by image use" value={mediaType} onChange={e=>{setPage(1);setMediaType(e.target.value)}}>
            <option value="">All uses</option>
            {mediaTypes.map(t=><option key={t}>{t}</option>)}
          </select>
        </div>

        <div className="pil-filters">
          <input value={search}
            placeholder="Search names and aliases"
            onChange={e => setSearch(e.target.value)} />

          <select value={categoryFilter}
            onChange={e => {
              setPage(1);
              setCategoryFilter(e.target.value);
            }}>
            <option value="">All categories</option>
            {roots.map(c => (
              <option key={c._id} value={c._id}>{c.name}</option>
            ))}
          </select>
        </div>

        <div className="pil-status-filter">
          <select value={statusFilter}
            aria-label="Filter product status"
            onChange={e => {
              setPage(1);
              setStatusFilter(e.target.value);
            }}>
            <option value="">All statuses</option>
            <option value="active">Active</option>
            <option value="inactive">Inactive</option>
          </select>
        </div>

        {loading ? <p>Loading library...</p> : listError ? (
          <div role="alert">
            <p>{listError}</p>
            <button
              type="button"
              onClick={() => setRevision(value => value + 1)}
            >
              Retry
            </button>
          </div>
        ) : (
          <div className="pil-table-wrap">
            <table>
              <thead>
                <tr>
                  <th>Image set</th>
                  <th>Alternate names</th>
                  <th>Category</th>
                  <th>Status</th>
                  <th>Actions</th>
                </tr>
              </thead>
              <tbody>
                {visible.map(product => (
                  <tr key={product._id}>
                    <td><div className="pil-preview">{product.preview&&<img src={product.preview} alt="" loading="lazy" width="58" height="58"/>}
                      <div><strong>{product.name}</strong><br/><small>{product.department||"Unassigned"} · {product.mediaType||"Product"}</small>
                      {(!product.mediaType||product.mediaType==="Product")&&<small>{product.linkedProducts ?? 0} linked products</small>}</div></div></td>
                    <td>{(product.aliases || []).join(", ") || "—"}</td>
                    <td>{categories.find(c =>
                      c._id === product.categoryId)?.name || "—"}</td>
                    <td>
                      <span className={product.isActive
                        ? "pil-active" : "pil-inactive"}>
                        {product.isActive ? "Active" : "Inactive"}
                      </span>
                    </td>
                    <td>
                      <div className="pil-row-actions">
                        <button disabled={busy}
                          onClick={() => openEdit(product._id)}>
                          Edit
                        </button>
                        <button disabled={busy}
                          onClick={() => toggleStatus(product)}>
                          {product.isActive ? "Deactivate" : "Activate"}
                        </button>
                      </div>
                    </td>
                  </tr>
                ))}
                {!visible.length && (
                  <tr><td colSpan={5}>No matching library products.</td></tr>
                )}
              </tbody>
            </table>
          </div>
        )}

        <div className="pil-pagination">
          <button disabled={page <= 1 || loading}
            onClick={() => setPage(p => p - 1)}>Previous</button>
          <span>Page {page} of {Math.max(1, pages)}</span>
          <button disabled={page >= pages || loading}
            onClick={() => setPage(p => p + 1)}>Next</button>
        </div>
      </section>
    </div>
  );
}
