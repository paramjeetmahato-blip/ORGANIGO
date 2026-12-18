import { useState } from "react";
import { imageLibraryRequest } from "../../services/productImageApi";
import { compressProductImage } from "../../utils/compressProductImage";
import "../../styles/admin/BulkProductImages.css";
import { suggestCategory } from "../../utils/categoryMaster";
import { suggestProductInfo } from "../../utils/productInformation.mjs";

const parentId = item =>
  String(item.parentCategory?._id || item.parentCategory || "");

export default function BulkProductImages({
  categories,
  onImported
}) {
  const [rows, setRows] = useState([]);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [progress, setProgress] = useState("");

  const roots = categories.filter(item => !parentId(item));

  function update(id, patch) {
    setRows(previous => previous.map(row =>
      row.id === id ? { ...row, ...patch } : row
    ));
  }

  async function selectFiles(event) {
    const files = Array.from(event.target.files || []);
    event.target.value = "";

    if (!files.length || busy) return;

    if (files.length > 40) {
      setError("Select a maximum of 40 photos per batch.");
      return;
    }

    setBusy(true);
    setError("");
    setProgress("Preparing photos...");

    try {
      const grouped = new Map();

      for (const file of files) {
        const name = file.name
          .replace(/\\.[^.]+$/, "")
          .replace(/__\\d+$/, "")
          .replace(/_/g, " ")
          .trim();

        if (!name) continue;

        const key = name.toLowerCase();

        if (!grouped.has(key)) {
          const info = suggestProductInfo(name);
          const category = suggestCategory(
            info?.name || name,
            categories,
            roots
          );
          grouped.set(key, {
            id: crypto.randomUUID(),
            name,
            aliases: info?.aliases
              .filter(value => value.toLowerCase() !== key)
              .join(", ") || "",
            categoryId: category?.categoryId || "",
            subCategoryId: category?.subCategoryId || "",
            allowQuantityMatch: Boolean(info),
            images: [],
            status: "Ready"
          });
        }

        const row = grouped.get(key);

        if (row.images.length >= 4) {
          throw new Error(name + ": maximum four photos.");
        }

        row.images.push(await compressProductImage(file));
      }

      setRows(Array.from(grouped.values()));
      setProgress("Review products before importing.");
    } catch (err) {
      setError(err.message);
      setProgress("");
    } finally {
      setBusy(false);
    }
  }

  async function importProducts() {
    if (busy || !rows.length) return;

    const pending = rows.filter(row => row.status !== "Imported");

    if (pending.some(row =>
      !row.name.trim() ||
      !row.categoryId ||
      !row.images.length
    )) {
      setError("Every product needs a name, category and photo.");
      return;
    }

    setBusy(true);
    setError("");

    let imported = 0;
    let failed = 0;

    try {
      for (const row of pending) {
        update(row.id, { status: "Importing..." });

        try {
          await imageLibraryRequest("", {
            method: "POST",
            body: {
              name: row.name.trim(),
              aliases: row.aliases.split(",")
                .map(value => value.trim())
                .filter(Boolean),
              categoryId: row.categoryId,
              subCategoryId: row.subCategoryId || null,
              allowQuantityMatch: row.allowQuantityMatch,
              images: row.images
            }
          });

          imported++;
          update(row.id, { status: "Imported" });
        } catch (err) {
          failed++;
          update(row.id, { status: err.message });
        }

        setProgress(
          imported + " imported | " + failed + " failed"
        );
      }

      onImported();
    } finally {
      setBusy(false);
    }
  }

  return (
    <section className="pil-panel pbi-panel">
      <h2>Bulk product photo import</h2>

      <p>
        Select up to 40 photos. Use filenames such as
        Apple__1.jpg and Apple__2.jpg to group photos
        of the same product.
      </p>

      <fieldset disabled={busy}>
        <label className="pbi-upload">
          Select product photos
          <input type="file" multiple
            accept="image/jpeg,image/png,image/webp"
            onChange={selectFiles} />
        </label>

        {rows.map(row => (
          <article className="pbi-row" key={row.id}>
            <div className="pbi-photos">
              {row.images.map((src, index) => (
                <img key={index} src={src}
                  alt={row.name + " " + (index + 1)} />
              ))}
            </div>

            <fieldset disabled={row.status === "Imported"}>
              <div className="pbi-fields">
                <label>
                  Product name
                  <input value={row.name} maxLength={150}
                    onChange={e => update(row.id, {
                      name: e.target.value
                    })} />
                </label>

                <label>
                  Alternate names
                  <input value={row.aliases}
                    placeholder="Seb, सेब"
                    onChange={e => update(row.id, {
                      aliases: e.target.value
                    })} />
                </label>

                <label>
                  Category
                  <select value={row.categoryId}
                    onChange={e => update(row.id, {
                      categoryId: e.target.value,
                      subCategoryId: ""
                    })}>
                    <option value="">Select category</option>
                    {roots.map(item => (
                      <option key={item._id} value={item._id}>
                        {item.name}
                      </option>
                    ))}
                  </select>
                </label>

                <label>
                  Subcategory
                  <select value={row.subCategoryId}
                    onChange={e => update(row.id, {
                      subCategoryId: e.target.value
                    })}>
                    <option value="">Select subcategory</option>
                    {categories.filter(item =>
                      parentId(item) === row.categoryId &&
                      row.categoryId
                    ).map(item => (
                      <option key={item._id} value={item._id}>
                        {item.name}
                      </option>
                    ))}
                  </select>
                </label>
              </div>

              <label className="pbi-check">
                <input type="checkbox"
                  checked={row.allowQuantityMatch}
                  onChange={e => update(row.id, {
                    allowQuantityMatch: e.target.checked
                  })} />
                Allow matching different loose-product quantities
              </label>

              <button type="button"
                onClick={() => setRows(previous =>
                  previous.filter(item => item.id !== row.id)
                )}>
                Remove
              </button>
            </fieldset>

            <p role="status">{row.status}</p>
          </article>
        ))}

        <button className="pil-primary"
          disabled={!rows.some(row => row.status !== "Imported")}
          onClick={importProducts}>
          Import reviewed products
        </button>
      </fieldset>

      {progress && <p role="status">{progress}</p>}
      {error && <p className="pil-error" role="alert">{error}</p>}
    </section>
  );
}
