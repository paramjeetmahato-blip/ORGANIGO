import TestingMediaImage from "../../components/TestingMediaImage";
import {shelfFor} from "../../utils/storeCatalog";
import { categoryMaster } from "../../utils/categoryMaster";
import { notifyCatalogChange } from "../../utils/storeCatalog";
import React, { useEffect, useState, useCallback, useMemo } from "react";

import { getToken } from "../../utils/auth";
import API_BASE_URL from "../../services/api";

import "../../styles/admin/CategoryManagement.css";

const API_URL = `${API_BASE_URL}/api/categories`;

// =====================================
// CREATE SLUG
// =====================================

function createSlug(value) {
  return value
    .toLowerCase()
    .trim()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-|-$/g, "");
}

// =====================================
// GET PARENT ID
// =====================================

function getParentId(category) {
  if (!category?.parentCategory) return "";

  if (typeof category.parentCategory === "object") {
    return category.parentCategory._id || "";
  }

  return category.parentCategory;
}

// =====================================
// COMPONENT
// =====================================

function CategoryManagement() {
  const token = getToken();

  const [categories, setCategories] = useState([]);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);

  const [error, setError] = useState("");
  const [success, setSuccess] = useState("");

  const initialForm = {
    name: "",
    description: "",
    image: "",
    parentCategory: "",
    department:"Auto", homepage:"Both", sortOrder: 0,
  };

  const [form, setForm] = useState(initialForm);
  const [department,setDepartment]=useState("All");
  const [query,setQuery]=useState("");
  const [open,setOpen]=useState(false);
  const [editingId, setEditingId] = useState(null);
  const [imagePreview, setImagePreview] = useState("");

  // =====================================
  // FETCH CATEGORIES
  // =====================================

  const fetchCategories = useCallback(async (signal) => {
    const response = await fetch(`${API_URL}/admin/all`, {
      headers: { Authorization: `Bearer ${token}` },
      signal,
    });
    const data = await response.json();
    if (!response.ok || !data.success) {
      throw new Error(data.message || "Unable to load categories.");
    }
    return Array.isArray(data.categories) ? data.categories : [];
  }, [token]);

  const refreshCategories = useCallback((signal) => {
    return fetchCategories(signal)
      .then(items => {
        if (!signal?.aborted) {
          setCategories(items);
          setError("");
        }
      })
      .catch(err => {
        if (!signal?.aborted) setError(err.message);
      })
      .finally(() => {
        if (!signal?.aborted) setLoading(false);
      });
  }, [fetchCategories]);

  useEffect(() => {
    const controller = new AbortController();
    refreshCategories(controller.signal);
    return () => controller.abort();
  }, [refreshCategories]);

  const reloadCategories = () => {
    setLoading(true);
    setError("");
    return refreshCategories();
  };

  // =====================================
  // ORGANIZE CATEGORY TREE
  // =====================================

  const categoryTree = useMemo(() => {
    const sortedCategories = [...categories].sort(
      (a, b) => (a.sortOrder || 0) - (b.sortOrder || 0)
    );

    const mainCategories = sortedCategories.filter(
      (category) => !getParentId(category)
    );

    const subCategories = sortedCategories.filter(
      (category) => getParentId(category)
    );

    const parentIds = new Set(
      mainCategories.map(item => item._id)
    );

    const childrenByParent = new Map();
    const unassignedCategories = [];

    for (const item of subCategories) {
      const parentId = getParentId(item);

      if (!parentIds.has(parentId)) {
        unassignedCategories.push(item);
        continue;
      }

      if (!childrenByParent.has(parentId)) {
        childrenByParent.set(parentId, []);
      }

      childrenByParent.get(parentId).push(item);
    }

    return {
      mainCategories: mainCategories.map(item => ({
        ...item,
        children: childrenByParent.get(item._id) || []
      })),
      unassignedCategories
    };
  }, [categories]);

  // =====================================
  // FORM INPUT
  // =====================================

  const handleChange = (e) => {
    const { name, value } = e.target;

    setForm((previous) => ({
      ...previous,
      [name]: value,
    }));
  };

  // =====================================
  // IMAGE UPLOAD
  // =====================================

  const handleImageChange = async (e) => {
    const file = e.target.files?.[0];

    if (!file) return;

    if (!["image/jpeg", "image/png", "image/webp"].includes(file.type)) {
      setError("Please select a JPG, PNG or WebP image.");
      e.target.value = "";
      return;
    }

    if (file.size > 10 * 1024 * 1024) {
      setError("Image must be smaller than 10 MB.");
      e.target.value = "";
      return;
    }

    setSaving(true);
    setError("");

    const url = URL.createObjectURL(file);

    try {
      const image = new Image();
      image.src = url;
      await image.decode();

      const canvas = document.createElement("canvas");
      canvas.width = 400;
      canvas.height = 400;

      const ctx = canvas.getContext("2d");

      if (!ctx) throw new Error("Image processing unavailable.");

      ctx.fillStyle = "#ffffff";
      ctx.fillRect(0, 0, 400, 400);

      const scale = Math.min(
        400 / image.width,
        400 / image.height
      );

      const width = image.width * scale;
      const height = image.height * scale;

      ctx.drawImage(
        image,
        (400 - width) / 2,
        (400 - height) / 2,
        width,
        height
      );

      const compressed = canvas.toDataURL("image/webp", 0.82);

      if (!compressed.startsWith("data:image/webp;base64,")) {
        throw new Error("WebP compression unavailable.");
      }

      setForm(previous => ({
        ...previous,
        image: compressed
      }));

      setImagePreview(compressed);
    } catch {
      setError("Unable to process image. Please try another image.");
      e.target.value = "";
    } finally {
      URL.revokeObjectURL(url);
      setSaving(false);
    }
  };

  // =====================================
  // RESET FORM
  // =====================================

  const resetForm = () => {
    setForm(initialForm);
    setEditingId(null);setOpen(false);
    setImagePreview("");
  };

  // =====================================
  // ADD / UPDATE CATEGORY
  // =====================================

  const installDefaults = async () => {
    if (saving || loading || !token) return;
    setSaving(true);
    setError("");
    setSuccess("");
    let created = 0;
    let skipped = 0;
    try {
      const existing = await fetchCategories();
      const ensure = async (name, parentCategory, image) => {
        const slug = createSlug(name);
        const found = existing.find(c => c.slug === slug);
        if (found) {
          if (getParentId(found) !== (parentCategory || "") || !found.isActive) return null;
          return found;
        }
        const response = await fetch(API_URL, {
          method: "POST",
          headers: {"Content-Type":"application/json", Authorization: `Bearer ${token}`},
          body: JSON.stringify({name, parentCategory, image, sortOrder: 0}),
        });
        const data = await response.json();
        if (!response.ok || !data.success) throw new Error(data.message || "Category installation failed.");
        existing.push(data.category);
        created++;
        return data.category;
      };
      for (const [parent, image, child] of categoryMaster) {
        const root = await ensure(parent, null, `/categories/${image}.webp`);
        if (!root) { skipped++; continue; }
        if (!await ensure(child, String(root._id), "")) skipped++;
      }
      setSuccess(`Installed ${created} new categories. ${skipped} conflicting or inactive rules skipped. Existing categories preserved.`);
    } catch (err) {
      setError(`${err.message} (${created} categories already installed; retry safely.)`);
    } finally {
      notifyCatalogChange();
      await reloadCategories();
      setSaving(false);
    }
  };

  const handleSubmit = async (e) => {
    e.preventDefault();

    if (!form.name.trim()) {
      alert("Please enter category name.");
      return;
    }

    if (!token) {
      setError("Please log in again.");
      return;
    }

    try {
      setSaving(true);
      setError("");
      setSuccess("");

      const payload = {
        name: form.name.trim(),
        slug: createSlug(form.name),
        description: form.description.trim(),
        image: form.image,
        parentCategory: form.parentCategory || null,
        department:form.department, homepage:form.homepage, sortOrder: Number(form.sortOrder) || 0,
      };

      const url = editingId
        ? `${API_URL}/${editingId}`
        : API_URL;

      const response = await fetch(url, {
        method: editingId ? "PUT" : "POST",

        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${token}`,
        },

        body: JSON.stringify(payload),
      });

      const data = await response.json();

      if (!response.ok || !data.success) {
        throw new Error(data.message || "Unable to save category.");
      }

      const message = editingId
        ? "Category updated successfully!"
        : "Category created successfully!";

      resetForm();

      notifyCatalogChange();
      setSuccess(message);

      await reloadCategories();
    } catch (err) {
      console.error("Save Category Error:", err);
      setError(err.message);
    } finally {
      setSaving(false);
    }
  };

  // =====================================
  // EDIT CATEGORY
  // =====================================

  const handleEdit = (category) => {
    setOpen(true);setEditingId(category._id);
    requestAnimationFrame(()=>document.querySelector(".category-form-card")?.scrollIntoView({block:"start"}));

    setForm({
      name: category.name || "",
      description: category.description || "",
      image: category.image || "",
      parentCategory: getParentId(category),
      department:category.department || "Auto", homepage:category.homepage || "Both", sortOrder: category.sortOrder ?? 0,
    });

    setImagePreview(category.image || "");

    setError("");
    setSuccess("");

    window.scrollTo({
      top: 0,
      behavior: "smooth",
    });
  };

  // =====================================
  // ACTIVATE / DEACTIVATE
  // =====================================

  const toggleStatus = async (category) => {
    const action = category.isActive ? "deactivate" : "activate";

    if (
      !window.confirm(
        `Are you sure you want to ${action} ${category.name}?`
      )
    ) {
      return;
    }

    try {
      setError("");
      setSuccess("");

      const response = await fetch(
        `${API_URL}/${category._id}/status`,
        {
          method: "PATCH",

          headers: {
            "Content-Type": "application/json",
            Authorization: `Bearer ${token}`,
          },

          body: JSON.stringify({
            isActive: !category.isActive,
          }),
        }
      );

      const data = await response.json();

      if (!response.ok || !data.success) {
        throw new Error(
          data.message || "Unable to update category status."
        );
      }

      notifyCatalogChange();
      setSuccess(
        `${category.name} status updated successfully!`
      );

      await reloadCategories();
    } catch (err) {
      console.error("Category Status Error:", err);
      setError(err.message);
    }
  };

  // =====================================
  // CATEGORY ROW
  // =====================================

  const matches = item => item.name.toLowerCase().includes(query.trim().toLowerCase());
  const visible=categoryTree.mainCategories.filter(item =>
    (department==="All" || shelfFor(item.name,item.department)===department) && (matches(item)||item.children.some(matches)));
  const detached=categoryTree.unassignedCategories.filter(item=>department==="All"&&matches(item));
  const canOrder = !saving && !query.trim() && department==="All";
  async function reorder(from,to) {
    if(!canOrder || from===to || Math.min(from,to)<0 || Math.max(from,to)>=visible.length)return;
    const rows=visible.map(({_id,updatedAt})=>({id:_id,updatedAt}));
    rows.splice(to,0,rows.splice(from,1)[0]);
    setSaving(true);
    setError("");
    try {
      const response=await fetch(API_URL+"/admin/reorder",{method:"POST",
        headers:{"Content-Type":"application/json",Authorization:"Bearer "+token},body:JSON.stringify({rows})});
      if(!response.ok) throw new Error((await response.json()).message);
      await refreshCategories();
    }catch(err){setError(err.message)}finally{setSaving(false)}
  }
  const renderCategoryRow = (category, isSubCategory = false) => {
    return (
      <tr
        key={category._id}
        draggable={!isSubCategory && canOrder}
        onDragStart={e=>e.dataTransfer.setData("application/x-organigo-category",category._id)}
        onDragOver={e=>{if(!isSubCategory && canOrder)e.preventDefault()}}
        onDrop={e=>{
          e.preventDefault();
          const id=e.dataTransfer.getData("application/x-organigo-category");
          if(!isSubCategory) reorder(visible.findIndex(row=>row._id===id),visible.indexOf(category));
        }}
        className={
          isSubCategory
            ? "category-subcategory-row"
            : "category-main-row"
        }
      >
        <td>
          <div
            className={`category-name-cell ${
              isSubCategory ? "category-child-name" : ""
            }`}
          >
            {isSubCategory && (
              <span className="category-tree-line" aria-hidden="true">&rsaquo;</span>
            )}

            {category.image ? (
              <TestingMediaImage
                src={category.image}
                alt={category.name}
              />
            ) : (
              <div className="category-placeholder">
                {category.name.slice(0,1)}
              </div>
            )}

            <strong>{category.name}</strong>
          </div>
        </td>

        <td>
          <span className="category-type-badge">
            {isSubCategory ? "Subcategory" : shelfFor(category.name,category.department)}
          </span>
        </td>

        <td>
          {isSubCategory
            ? categoryTree.mainCategories.find(
                (item) => item._id === getParentId(category)
              )?.name || "—"
            : "—"}
        </td>

        <td><span className="mobile-sort">Order </span>{category.sortOrder ?? 0}
          {!isSubCategory && canOrder && [-1,1].map(delta=><button key={delta} type="button"
            className="category-shift" aria-label={`Move ${category.name} ${delta<0?"up":"down"}`}
            disabled={!visible[visible.indexOf(category)+delta]}
            onClick={()=>reorder(visible.indexOf(category),visible.indexOf(category)+delta)}>
            {delta<0?"\u2191":"\u2193"}</button>)}</td>

        <td>
          <span
            className={`category-status ${
              category.isActive ? "active" : "inactive"
            }`}
          >
            {category.isActive ? "Active" : "Inactive"}
          </span>
        </td>

        <td>
          <div className="category-actions">
            <button
              type="button"
              className="category-edit-btn"
              onClick={() => handleEdit(category)}
            >
              Edit
            </button>

            <button
              type="button"
              className="category-status-btn"
              onClick={() => toggleStatus(category)}
            >
              {category.isActive ? "Deactivate" : "Activate"}
            </button>
          </div>
        </td>
      </tr>
    );
  };

  // =====================================
  // RENDER
  // =====================================

  return (
    <section className="category-management">

      {/* HEADER */}

      <div className="catalog-title">
        <div><h1>Categories</h1><p>Organise your storefront by department.</p></div>
        <button type="button" className="category-save-btn" disabled={saving} onClick={()=>{resetForm();setOpen(!open)}}>
          {open?"Close form":"+ Add category"}</button>
      </div>
      <div className="catalog-tabs" aria-label="Filter categories">
        {["All","Fresh","Kitchen","Mart"].map(name=><button key={name} type="button" aria-pressed={department===name}
          onClick={()=>setDepartment(name)}>{name}</button>)}
      </div>
      {/* MESSAGES */}

      {error && (
        <div className="category-message error">
          {error}
        </div>
      )}

      {success && (
        <div className="category-message success">
          {success}
        </div>
      )}

      {/* CATEGORY FORM */}

      {open && <div className="category-form-card">
        <div className="category-card-heading">
          <div>
            <h2>
              {editingId ? "Edit Category" : "Create New Category"}
            </h2>

            <p>
              Add a main category or create a subcategory.
            </p>
          </div>
        </div>

        <form onSubmit={handleSubmit}>
          <div className="category-form-grid">

            <div className="category-field">
              <label>Category Name *</label>

              <input
                type="text"
                name="name"
                value={form.name}
                onChange={handleChange}
                list="category-suggestions"
                placeholder="Example: Fruits"
                required
              />
            </div>

            <datalist id="category-suggestions">
              {[...new Set(categoryMaster.map(row=>row[0]))].filter(name=>department==="All" || shelfFor(name)===department)
                .map(name=><option key={name} value={name}/>)}
            </datalist>
            <div className="category-field">
              <label>Parent Category</label>

              <select
                name="parentCategory"
                value={form.parentCategory}
                onChange={handleChange}
              >
                <option value="">Main Category</option>

                {categoryTree.mainCategories
                  .filter((item) => item.isActive && item._id !== editingId)
                  .map((item) => (
                    <option key={item._id} value={item._id}>
                      {item.name}
                    </option>
                  ))}
              </select>
              {form.name.trim() && <small>Storefront · {shelfFor(categoryTree.mainCategories.find(p=>p._id===form.parentCategory)?.name || form.name.trim())}</small>}
            </div>

            <div className="category-field">
              {!form.parentCategory && <>
                <label htmlFor="category-department">Department</label>
                <select id="category-department" name="department" value={form.department} onChange={handleChange}>
                  {["Auto","Fresh","Kitchen","Mart"].map(x=><option key={x}>{x}</option>)}
                </select>
                <label htmlFor="category-home">Homepage display</label>
                <select id="category-home" name="homepage" value={form.homepage} onChange={handleChange}>
                  {["Both","Mobile","Desktop","Hidden"].map(x=><option key={x}>{x}</option>)}
                </select>
              </>}
              <label>Sort Order</label>

              <input
                type="number"
                name="sortOrder"
                value={form.sortOrder}
                onChange={handleChange}
                min="0"
              />
            </div>

            <div className="category-field">
              <label>Category Image</label>

              <input
                type="file"
                accept="image/jpeg,image/png,image/webp"
                disabled={saving}
                onChange={handleImageChange}
              />
            </div>
          </div>

          <div className="category-field">
            <label>Description</label>

            <textarea
              name="description"
              value={form.description}
              onChange={handleChange}
              placeholder="Enter category description..."
              rows="3"
            />
          </div>

          {imagePreview && (
            <div className="category-image-preview">
              <TestingMediaImage
                src={imagePreview}
                alt="Category preview"
              />
            </div>
          )}

          <div className="category-form-actions">
            <button
              type="submit"
              className="category-save-btn"
              disabled={saving}
            >
              {saving
                ? "Saving..."
                : editingId
                ? "Update Category"
                : "Create Category"}
            </button>

            {editingId && (
              <button
                type="button"
                className="category-cancel-btn"
                onClick={() => {
                  resetForm();
                  setError("");
                  setSuccess("");
                }}
              >
                Cancel
              </button>
            )}
          </div>
        </form>
      </div>}

      {/* CATEGORY TREE LIST */}

      <div className="category-list-card">
        <div className="category-card-heading">
          <div>
            <h2>{department==="All"?"All categories":department} ({visible.length+detached.length})</h2>
            <p>
              Subcategories follow their parent department.
            </p>
          </div>

          <button
            type="button"
            className="category-refresh-btn"
            onClick={reloadCategories}
            disabled={loading}
          >
            ↻ Refresh
          </button>
        </div>

        <input type="search" className="catalog-search" value={query} onChange={e=>setQuery(e.target.value)}
          placeholder="Search categories and subcategories" aria-label="Search categories"/>
        {loading ? (
          <div className="category-empty">
            Loading categories...
          </div>
        ) : !visible.length && !detached.length ? (
          <div className="category-empty">
            <h3>No Categories Found</h3>
            <p>Change the filter or add a category.</p>
          </div>
        ) : (
          <div className="category-table-wrapper">
            <table className="category-table">

              <thead>
                <tr>
                  <th>Category</th>
                  <th>Department</th>
                  <th>Parent</th>
                  <th>Sort Order</th>
                  <th>Status</th>
                  <th>Actions</th>
                </tr>
              </thead>

              <tbody>
                {visible.map((mainCategory) => (
                  <React.Fragment key={mainCategory._id}>
                    {renderCategoryRow(mainCategory)}

                    {mainCategory.children.map((subCategory) =>
                      renderCategoryRow(subCategory, true)
                    )}
                  </React.Fragment>
                ))}

                {detached.map(
                  (category) => renderCategoryRow(category, true)
                )}
              </tbody>

            </table>
          </div>
        )}
      </div>

      <details className="catalog-defaults">
        <summary>Starter categories</summary>
        <p>Add missing categories for Fresh, Kitchen and Mart. Existing entries are preserved.</p>
        <button type="button" className="category-save-btn" disabled={saving||loading} onClick={installDefaults}>Install missing categories</button>
      </details>
    </section>
  );
}

export default CategoryManagement;