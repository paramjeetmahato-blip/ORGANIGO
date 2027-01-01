import TestingMediaImage from "../../components/TestingMediaImage";
import {suggestFoodType} from "../../utils/suggestFoodType.mjs";
import Icon from "../components/Icon";
import "../../styles/admin/storeDesk.css";
import AdvancedProductConfig from "../components/AdvancedProductConfig";
import SubscriptionEditor from "../features/subscriptions/components/SubscriptionEditor";
import { useRequestIdentity } from "../hooks/useRequestIdentity";
import { formatFixedPrice as formatPrice } from "../../utils/formatters.mjs";
import {shelfFor} from "../../utils/storeCatalog";
import { matchPhoto, inventoryMatch } from "../../utils/productPhotos.mjs";
import { SharedStock, MasterRates } from "./StoreCommerce";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";

import { notifyCatalogChange, serviceFor } from "../../utils/storeCatalog";
import { getToken } from "../../utils/auth";
import API_BASE_URL from "../../services/api";

import { suggestCategory } from "../../utils/categoryMaster";
import "../../styles/admin/ProductInventory.css";
import "../../styles/admin/ProductGallery.css";
import { findProductImages } from "../../services/productImageApi";
import { compressProductImage } from "../../utils/compressProductImage";

const API_URL = `${API_BASE_URL}/api`;

const initialForm = {
  name: "",foodType:"",brand:"",gstRate:"",
  description: "",
  packTemplates:[], sku:"", barcode:"", hsn:"",
  supplierName: "",
  licenceType: "",
  licenceNumber: "",
  image: "",
  images: [],
  categoryId: "",
  subCategoryId: "",
  productType: "retail",
  pricingMode: "single",
  purchasePrice: "",
  price: "",
  originalPrice: "",
  unit: "1 kg",
  minOrderQuantity: 1,
  stock: 0,
  bulkPriceTiers: [],
  variants: [],
  isSpecial: false,
  isDemanding: false,
  isOnOffer: false,
};

// =====================================
// HELPERS
// =====================================

const getParentId = (category) => {
  if (!category?.parentCategory) {
    return "";
  }

  if (typeof category.parentCategory === "object") {
    return String(category.parentCategory._id || "");
  }

  return String(category.parentCategory);
};


const calculateProfit = (purchase, selling) => {
  return Number(selling || 0) - Number(purchase || 0);
};

// =====================================
// COMPONENT
// =====================================

function ProductInventory({stores, selected, select, ...props}) {
  const branchId = stores?.find(store=>store._id===selected)?._id || stores?.[0]?._id;
  if(props.master)return <BranchProducts branchId="master" {...props}/>;
  if (!branchId) return <p>No store assigned.</p>;
  return <div className="st-stack">
    {stores.length>1 && <label className="st-panel store-commerce">Store
      <select value={branchId} onChange={event=>select(event.target.value)}>
        {stores.map(store=><option value={store._id} key={store._id}>{store.branchName} - {store.branchCode}</option>)}
      </select>
    </label>}
    {!props.startAdd && <SharedStock key={"stock-"+branchId} branchId={branchId}/>}
    {!props.startAdd && props.canManageSubscriptions && (
      <details className="st-panel subscription-management">
        <summary>Subscription Management</summary>
        <SubscriptionEditor
          key={"subscription-"+branchId}
          branchId={branchId}
        />
      </details>
    )}
    <BranchProducts demoStore={stores.find(s=>s._id===branchId)?.branchCode==="CHAIBASA001"} key={branchId} branchId={branchId} {...props}/>
  </div>;
}

function BranchProducts({
    branchId,startAdd,service,onChangeTab,master=false,demoStore=false,initialFilter="",
    canManageProducts = false
  }) {
  const [showForm,setShowForm] = useState(startAdd && canManageProducts);
  const [advanced,setAdvanced] = useState(false);
  const [group,setGroup] = useState(service);
  const [department,setDepartment]=useState("All");
  const [stockFilter,setStockFilter] = useState(initialFilter);
  const [imageBusy,setImageBusy] = useState(false);
  const token = getToken();
  const endpoint=API_URL+"/products"+(master?"/master":"");

  const [products, setProducts] = useState([]);
  const [categories, setCategories] = useState([]);

  const [loading, setLoading] = useState(true);
  const [listError,setListError]=useState("");
  const [refreshing,setRefreshing]=useState(false);
  const pending = loading || refreshing;
  const resetFilters=()=>{
    setDepartment("All");setStockFilter("");setFilterType("all");setSearch("");
  };
  const [saving, setSaving] = useState(false);

  const [error, setError] = useState("");
  const [success, setSuccess] = useState("");

  const [form, setForm] = useState(initialForm);
  const [manualCategory, setManualCategory] = useState(false);

  const [editingId, setEditingId] = useState(null);
  const [photoMode, setPhotoMode] = useState("auto");

  const [libraryResult, setLibraryResult] = useState(null);

  const lookupName = form.name.trim();

  const lookupEnabled =
    photoMode === "auto" &&
    lookupName.length >= 2 &&
    lookupName.length <= 150 &&
    !!branchId;

  const lookupKey = useRequestIdentity([
    lookupName, branchId, photoMode
  ]);

  const currentLookup =
    lookupEnabled && libraryResult?.key === lookupKey
      ? libraryResult
      : null;

  const libraryMatch = currentLookup?.product ?? null;
  const libraryError = currentLookup?.error ?? "";
  const libraryLoading = lookupEnabled && !currentLookup;

  useEffect(() => {
    if (!lookupEnabled) return;

    const controller = new AbortController();

    const timer = setTimeout(async () => {
      try {
        const product = await findProductImages(
          lookupName,
          branchId,
          controller.signal
        );

        if (!controller.signal.aborted) {
          setLibraryResult({
            key: lookupKey,
            product,
            error: ""
          });
        }
      } catch {
        if (!controller.signal.aborted) {
          setLibraryResult({
            key: lookupKey,
            product: null,
            error: "Image library unavailable. You can upload photos manually."
          });
        }
      }
    }, 400);

    return () => {
      clearTimeout(timer);
      controller.abort();
    };
  }, [lookupName, branchId, lookupEnabled, lookupKey]);
  const [failedPhoto, setFailedPhoto] = useState("");
  const [readyPhoto, setReadyPhoto] = useState("");
  const upload = useRef(null);
  const suggestion = useMemo(() => matchPhoto(form.name, products.filter(p=>p._id!==editingId)), [form.name,products,editingId]);
  const automaticImages =
    libraryLoading ? [] :
    Array.isArray(libraryMatch?.images) && libraryMatch.images.length
      ? libraryMatch.images.slice(0, 4)
      : suggestion?.label === "From your store" && suggestion?.src
        ? [suggestion.src]
        : [];

  const candidate = photoMode === "auto"
    ? automaticImages[0]
    : form.image;
  const imagePreview = candidate && candidate!==failedPhoto ? candidate : "";
  const pendingPhoto = !!imagePreview && readyPhoto!==imagePreview;

  const gallery = [...new Set([
    imagePreview,
    ...(photoMode === "auto"
      ? automaticImages
      : form.images || [])
  ].filter(Boolean))].slice(0, 4);

  const updateGallery = (images) => {
    const nextPrimary = images[0] || "";

    if (nextPrimary !== candidate) {
      setFailedPhoto("");
      setReadyPhoto("");
    }
    setPhotoMode("upload");
    setForm(previous => ({
      ...previous,
      image: images[0] || "",
      images
    }));
  };

  const removeGalleryImage = index => {
    updateGallery(gallery.filter((_, i) => i !== index));
  };

  const makePrimary = index => {
    updateGallery([
      gallery[index],
      ...gallery.filter((_, i) => i !== index)
    ]);
  };

  const [search, setSearch] = useState("");
  const [filterType, setFilterType] = useState("all");

  // =====================================
  // CATEGORY STRUCTURE
  // =====================================

  const mainCategories = useMemo(() => {
    return categories
      .filter((item) => !getParentId(item) && item.isActive)
      .sort((a, b) => a.name.localeCompare(b.name));
  }, [categories]);

  const choices = useMemo(
    () => mainCategories.filter(
      category => !group || serviceFor(category.name) === group
    ),
    [mainCategories, group]
  );
  // Synchronize valid automatic category suggestions.
  if (libraryMatch && !editingId && !manualCategory) {
    const categoryId = String(
      libraryMatch.categoryId?._id ||
      libraryMatch.categoryId || ""
    );

    const parent = choices.find(
      item => String(item._id) === categoryId
    );

    if (parent) {
      const childId = String(
        libraryMatch.subCategoryId?._id ||
        libraryMatch.subCategoryId || ""
      );

      const child = categories.find(item =>
        item.isActive &&
        String(item._id) === childId &&
        getParentId(item) === categoryId
      );

      const subCategoryId = child ? childId : "";

      if (
        form.categoryId !== categoryId ||
        form.subCategoryId !== subCategoryId
      ) {
        setForm(previous => ({
          ...previous,
          categoryId,
          subCategoryId
        }));
      }
    }
  }

  const selectedMain = mainCategories.find(item => String(item._id) === form.categoryId);
  const storefrontService = selectedMain && serviceFor(selectedMain.name);
  const previewPrice = form.pricingMode === "variants"
    ? form.variants.filter(item => item.price !== "").map(item => Number(item.price)).sort((a,b) => a-b)[0]
    : form.price;

  const subCategories = useMemo(() => {
    return categories
      .filter(
        (item) =>
          form.categoryId && getParentId(item) === form.categoryId &&
          item.isActive
      )
      .sort((a, b) => a.name.localeCompare(b.name));
  }, [categories, form.categoryId]);

  // =====================================
  // FETCH PRODUCTS
  // =====================================

  const fetchProducts = useCallback(async () => {
    try {
      const response = await fetch(endpoint+(master?"/all":"/admin/all"), {
        headers: {
          Authorization: `Bearer ${token}`, "X-Store-Id": branchId,
        },
      });

      const data = await response.json();

      if (!response.ok || !data.success) {
        throw new Error(data.message || "Unable to load products.");
      }

      setListError("");
      setProducts(Array.isArray(data.products) ? data.products : []);
    } catch (err) {
      console.error("Product Fetch Error:", err);
      setListError(err.message);
    }
  }, [token, branchId,endpoint,master]);

  // =====================================
  // FETCH CATEGORIES
  // =====================================

  const fetchCategories = useCallback(async () => {
    try {
      const response = await fetch(`${API_URL}/categories/admin/all`, {
        headers: {
          Authorization: `Bearer ${token}`, "X-Store-Id": branchId,
        },
      });

      const data = await response.json();

      if (!response.ok || !data.success) {
        throw new Error(data.message || "Unable to load categories.");
      }

      setCategories(
        Array.isArray(data.categories) ? data.categories : []
      );
    } catch (err) {
      console.error("Category Fetch Error:", err);
      setError(err.message);
    }
  }, [token, branchId]);

  useEffect(() => {
    const loadData = async () => {
      setLoading(true);

      await Promise.all([
        fetchProducts(),
        fetchCategories(),
      ]);

      setLoading(false);
    };

    loadData();
  }, [fetchProducts, fetchCategories]);

  // =====================================
  // FORM CHANGE
  // =====================================

  const foodSuggestion = suggestFoodType(form.name);
  const handleChange = (e) => {
    const { name, value, type, checked } = e.target;

    if (name === "categoryId" || name === "subCategoryId") setManualCategory(true);
    const suggestion = name === "name" && !editingId && !manualCategory
      ? suggestCategory(value, categories, choices) : null;
    setForm(previous => ({
      ...previous,
      [name]: type === "checkbox" ? checked : value,
      ...(name === "categoryId" ? {subCategoryId: ""} : {}),
      ...(name === "name" && !editingId && !manualCategory
        ? suggestion || {categoryId: "", subCategoryId: ""} : {}),
    }));
  };

  // =====================================
  // IMAGE UPLOAD
  // =====================================

  const handleImageChange = async (e) => {
    const files = Array.from(e.target.files || []);
    e.target.value = "";

    if (!files.length || saving || imageBusy) return;

    const current = [...gallery];

    if (current.length + files.length > 4) {
      setError("Maximum 4 product images allowed.");
      return;
    }

    setImageBusy(true);
    setError("");

    try {
      const compressed = [];

      for (const file of files) {
        compressed.push(await compressProductImage(file));
      }

      updateGallery(
        [...new Set([...current, ...compressed])].slice(0, 4)
      );
    } catch (error) {
      setError(error.message || "Unable to process images.");
    } finally {
      setImageBusy(false);
    }
  };

  const changePhoto = mode => {
    setPhotoMode(mode);
    setFailedPhoto("");
    setError("");
    setForm(previous=>({...previous,image:"",images:[]}));
  };

  // =====================================
  // RESET FORM
  // =====================================

  const resetForm = () => {
    setManualCategory(false);
    setForm(initialForm);
    setAdvanced(false);
    setEditingId(null);
    setPhotoMode("auto");
    setFailedPhoto("");
  };

  // =====================================
  // BULK PRICE TIERS
  // =====================================

  const addBulkTier = () => {
    setForm((previous) => ({
      ...previous,
      bulkPriceTiers: [
        ...previous.bulkPriceTiers,
        {
          minQuantity: 5,
          maxQuantity: null,
          price: "",
        },
      ],
    }));
  };

  const updateBulkTier = (index, field, value) => {
    setForm((previous) => ({
      ...previous,
      bulkPriceTiers: previous.bulkPriceTiers.map((tier, i) =>
        i === index ? { ...tier, [field]: value } : tier
      ),
    }));
  };

  const removeBulkTier = (index) => {
    setForm((previous) => ({
      ...previous,
      bulkPriceTiers: previous.bulkPriceTiers.filter(
        (_, i) => i !== index
      ),
    }));
  };

  // =====================================
  // VARIANTS
  // =====================================

  const addVariant = () => {
    setForm((previous) => ({
      ...previous,
      variants: [
        ...previous.variants,
        {
          name: "",
          sku: "",
          unit: "1 kg",
          purchasePrice: 0,
          price: "",
          originalPrice: 0,
          stock: 0,
          bulkPriceTiers: [],
          isActive: true,
        },
      ],
    }));
  };

  const updateVariant = (index, field, value) => {
    setForm((previous) => ({
      ...previous,
      variants: previous.variants.map((variant, i) =>
        i === index ? { ...variant, [field]: value } : variant
      ),
    }));
  };

  const removeVariant = (index) => {
    setForm((previous) => ({
      ...previous,
      variants: previous.variants.filter((_, i) => i !== index),
    }));
  };

  // =====================================
  // SAVE PRODUCT
  // =====================================

  const handleSubmit = async (e) => {
    e.preventDefault();
    if (!canManageProducts) return;

    setError("");
    setSuccess("");

    if (!form.name.trim()) {
      setError("Product name is required.");
      return;
    }

    if (!form.categoryId) {
      setError("Please select a main category.");
      return;
    }

    if (
      form.pricingMode === "variants" &&
      form.variants.length === 0
    ) {
      setError("Please add at least one product variant.");
      return;
    }

    if (
      form.pricingMode !== "variants" &&
      (form.price === "" || Number(form.price) < 0)
    ) {
      setError("Please enter a valid selling price.");
      return;
    }

    if (
      form.pricingMode === "variants" &&
      form.variants.some(
        (variant) =>
          !variant.name.trim() ||
          variant.price === "" ||
          Number(variant.price) < 0
      )
    ) {
      setError("Every variant needs a name and valid selling price.");
      return;
    }

    if (saving || imageBusy) return;

    if (photoMode === "auto" && libraryLoading) {
      setError("Please wait while matching product photos.");
      return;
    }
    if (pendingPhoto || (candidate && !imagePreview)) {
      setError("Wait for the photo, upload another one or select No photo.");
      return;
    }
    const again = e.nativeEvent.submitter?.value === "again";
    const payload = {
      ...form,
      imageLibraryId: photoMode==="auto" ? libraryMatch?._id || null :
        photoMode==="saved" ? form.imageLibraryId || null : null,
      image: imagePreview,
      images: gallery,

      purchasePrice: Number(form.purchasePrice || 0),
      price:
        form.pricingMode === "variants"
          ? Math.min(
              ...form.variants.map((variant) => Number(variant.price))
            )
          : Number(form.price),

      originalPrice: Number(form.originalPrice || 0),
      stock: Number(form.stock || 0),
      minOrderQuantity: Number(form.minOrderQuantity || 1),

      bulkPriceTiers: form.bulkPriceTiers.map((tier) => ({
        minQuantity: Number(tier.minQuantity),
        maxQuantity:
          tier.maxQuantity === "" || tier.maxQuantity === null
            ? null
            : Number(tier.maxQuantity),
        price: Number(tier.price),
      })),

      variants: form.variants.map((variant) => ({
        ...variant,
        purchasePrice: Number(variant.purchasePrice || 0),
        price: Number(variant.price),
        originalPrice: Number(variant.originalPrice || 0),
        stock: Number(variant.stock || 0),
        bulkPriceTiers: (variant.bulkPriceTiers || []).map((tier) => ({
          minQuantity: Number(tier.minQuantity),
          maxQuantity:
            tier.maxQuantity === "" || tier.maxQuantity === null
              ? null
              : Number(tier.maxQuantity),
          price: Number(tier.price),
        })),
      })),

      sellerType: "ORGANIGO",
      sellerId: null,
    };

    try {
      setSaving(true);

      const response = await fetch(
        editingId
          ? endpoint+"/"+editingId
          : endpoint,
        {
          method: editingId ? "PUT" : "POST",

          headers: {
            ...(editingId ? {
              "X-Stock-Version": products.find(p=>p._id===editingId)?.stockVersion,
              "X-Previous-Stock": products.find(p=>p._id===editingId)?.stock,
            } : {}),
            "Content-Type": "application/json",
            Authorization: `Bearer ${token}`, "X-Store-Id": branchId,
          },

          body: JSON.stringify(payload),
        }
      );

      const data = await response.json();

      if (!response.ok || !data.success) {
        throw new Error(data.message || "Unable to save product.");
      }

      notifyCatalogChange();
      setSuccess(
        data.message
      );

      resetForm();
      if (again) {
        setForm({...initialForm,categoryId:form.categoryId,subCategoryId:form.subCategoryId,unit:form.unit});

      } else { setShowForm(false);if(startAdd) onChangeTab("inventory"); setGroup(""); setSearch(""); setStockFilter(""); setFilterType("all"); }
      window.scrollTo(0,0);
      await fetchProducts();
    } catch (err) {
      console.error("Save Product Error:", err);
      setError(err.message);
    } finally {
      setSaving(false);
    }
  };

  // =====================================
  // EDIT PRODUCT
  // =====================================

  async function review(product,action){
    if(!master || saving)return;
    setSaving(true);setError("");setSuccess("");
    try{
      const response=await fetch(endpoint+"/"+product._id+"/review",{
        method:"PATCH",headers:{Authorization:"Bearer "+token,"Content-Type":"application/json"},
        body:JSON.stringify({action,updatedAt:product.updatedAt})
      });
      const data=await response.json();
      if(!response.ok)throw new Error(data.message || "Unable to review product.");
      notifyCatalogChange();
      await fetchProducts();
      setSuccess("Catalogue status updated.");
    }catch(err){setError(err.message)}finally{setSaving(false)}
  }

  const handleEdit = (product) => {
    if (!canManageProducts) return;
    setGroup("");
    setShowForm(true);
    setAdvanced(true);
    setEditingId(product._id);

    setForm({
      ...initialForm,
      ...product,

      categoryId: product.categoryId?._id || product.categoryId || "",
      subCategoryId:
        product.subCategoryId?._id || product.subCategoryId || "",

      purchasePrice: product.purchasePrice ?? "",
      price: product.price ?? "",
      originalPrice: product.originalPrice ?? "",
      stock: product.stock ?? 0,

      bulkPriceTiers: product.bulkPriceTiers || [],
      variants: product.variants || [],
    });

    setForm(previous => ({
      ...previous,
      image: product.images?.[0] || product.image || "",
      images: Array.isArray(product.images) && product.images.length
        ? product.images.slice(0, 4)
        : product.image ? [product.image] : []
    }));

    setPhotoMode("saved");
    setFailedPhoto("");

    setError("");
    setSuccess("");

    window.scrollTo({
      top: 0,
      behavior: "smooth",
    });
  };

  // =====================================
  // DELETE PRODUCT
  // =====================================

  const handleDelete = async (product) => {
    if (!canManageProducts) return;
    if (
      !window.confirm(
        `Move "${product.name}" to Deleted Products?`
      )
    ) {
      return;
    }

    try {
      setError("");
      setSuccess("");

      const response = await fetch(
        `${API_URL}/products/${product._id}`,
        {
          method: "DELETE",
          headers: {
            Authorization: `Bearer ${token}`, "X-Store-Id": branchId,
          },
        }
      );

      const data = await response.json();

      if (!response.ok || !data.success) {
        throw new Error(data.message || "Unable to delete product.");
      }

      notifyCatalogChange();
      setSuccess("Product moved to Deleted Products.");

      await fetchProducts();
    } catch (err) {
      setError(err.message);
    }
  };

  // =====================================
  // FILTER PRODUCTS
  // =====================================

  const departmentFor=useCallback(product=>{
    const id=product.categoryId?._id || product.categoryId;
    const category=categories.find(item=>item._id===id);
    return shelfFor(category?.name || product.category,category?.department);
  },[categories]);
  const filteredProducts = useMemo(() => {
    return products.filter(product => (department==="All" || departmentFor(product)===department) && inventoryMatch(product, search, master ? "" : stockFilter)
      && (!master || !stockFilter || product.reviewState === stockFilter)
      && (filterType === "all" || product.productType === filterType));
  }, [products, search, filterType, stockFilter, master, department, departmentFor]);

  // =====================================
  // SUMMARY
  // =====================================

  const scopedProducts=department==="All"?products:products.filter(p=>departmentFor(p)===department);
  const counters = master ? [
    ["", "All products", scopedProducts.length],
    ...["Pending","Approved","Disabled","Rejected"].map(title => [
      title.toUpperCase(), title, scopedProducts.filter(p => p.reviewState === title.toUpperCase()).length
    ])
  ] : [
    ["", "All products", scopedProducts.length],
    ["low", "Low stock (5 or fewer)", scopedProducts.filter(p=>Number(p.stock||0)<=5).length],
    ["empty", "Out of stock", scopedProducts.filter(p=>!Number(p.stock)).length],
    ["missing", "Missing photo", scopedProducts.filter(p=>!p.image).length],
  ];

  return (
    <section className={"product-inventory"+(!master && !showForm?" stock-desk":"")}>

      {/* HEADER */}

      <div className="pi-header">
        <div>

          <h1>{master ? "Master catalogue" : showForm ? editingId ? "Edit product" : "Add product" : "Products & stock"}</h1>
          <p>{master ? "Review requests and manage shared photos and packs. Set each store’s price and stock separately." :
            "Use a shared product or request approval for a new pack."}</p>
        </div>
        {showForm ? <button className="st-btn" disabled={saving || imageBusy} onClick={()=>{resetForm();setGroup("");setShowForm(false);if(startAdd) onChangeTab("inventory");setError("");}}>Back to products</button> :
          <button className="st-primary"
    disabled={!canManageProducts}
    onClick={()=>{setSuccess("");if(master)setShowForm(true);else onChangeTab("add");}}>
    {master?"+ Add master product":"+ Request product"}
  </button>}
      </div>

      {/* MESSAGES */}

      {error && <div className="pi-message error">{error}</div>}
      {success && <div className="pi-message success">{success}</div>}

      {/* SUMMARY */}

      {!showForm && <div className="catalog-tabs" aria-label="Filter products">
        {["All","Fresh","Kitchen","Mart"].map(name=><button key={name} type="button" aria-pressed={department===name}
          onClick={()=>setDepartment(name)}>{name} {!master && <small>{pending || listError ? "…" : name==="All" ? products.length : products.filter(p=>departmentFor(p)===name).length}</small>}</button>)}
      </div>}
      {!showForm && <div className="pi-summary-grid pi-inventory-counts">
        {counters.map(([key,title,count])=><button key={title} className="pi-summary-card"
          aria-pressed={stockFilter===key} onClick={()=>{setStockFilter(key);setSearch("");setFilterType("all")}}>
          <span>{title}</span><strong>{pending || listError ? "—" : count}</strong>
        </button>)}
      </div>}

      {master && !showForm && (import.meta.env.DEV || import.meta.env.MODE==="catalog-testing") && ["localhost","127.0.0.1","organigo-testing.vercel.app"].includes(location.hostname) &&
        <ProduceSetup products={products} token={token}/>}
      {master && !showForm && <details className="catalog-defaults"><summary>Set store pricing &amp; stock</summary>
        <MasterRates key={products.map(p=>p.updatedAt).join()}/></details>}
      {showForm && <div className="pi-card">
        {demoStore && !master && !editingId && canManageProducts && (import.meta.env.DEV || import.meta.env.MODE==="catalog-testing") &&
          ["localhost","127.0.0.1","organigo-testing.vercel.app"].includes(location.hostname) &&
          <DemoRequests refresh={fetchProducts} endpoint={endpoint} categories={mainCategories} branchId={branchId} token={token}/>}
        <form onSubmit={handleSubmit}>
          <div className="st-head"><h2>{group || "Product details"}</h2>
            {group && <button className="st-link" type="button" onClick={()=>setGroup("")}>All services</button>}</div>
          {!loading && !choices.length && <p role="alert">Ask your Super Admin to add an active website category.</p>}
          {(!editingId || master) && <div className="pi-form-grid">
            <label className="pi-field">Brand (optional)<input name="brand" value={form.brand||""} maxLength={80} onChange={handleChange}/></label>
            <label className="pi-field">GST % (optional)<input name="gstRate" type="number" min="0" max="100" step="0.01" value={form.gstRate??""} onChange={handleChange}/></label>
          </div>}
          <fieldset className="catalog-identity" disabled={!master && !!editingId}>
          <label className="pi-field">
            Food classification
            <select name="foodType" value={form.foodType || ""} onChange={handleChange}>
              <option value="">Not specified / Non-food</option>
              <option value="VEG">Veg</option>
              <option value="NON_VEG">Non-veg</option>
            </select>
          </label>
          {!form.foodType && foodSuggestion && <button type="button" className="st-link"
            onClick={() => setForm(current => ({...current, foodType:foodSuggestion}))}>
            Suggested from name: {foodSuggestion === "VEG" ? "Veg" : "Non-veg"} &middot; Apply after checking ingredients
          </button>}
          {/* BASIC DETAILS */}



          <div className="pi-form-grid">

            <div className="pi-field">
              <label>Product Name *</label>
              <input
                name="name"
                value={form.name}
                onChange={handleChange}
                placeholder="Example: Fresh Apple"
                required
              />
            </div>

            <div className="pi-field">
              <label>Main Category *</label>
              {!editingId && <small>{manualCategory ? "Manual selection" : "Suggested from product name; you can change it."}</small>}
              {!editingId && manualCategory && <button type="button" className="st-link" onClick={() => {setManualCategory(false); const match = suggestCategory(form.name, categories, choices); setForm(p => ({...p, ...(match || {categoryId: "", subCategoryId: ""})}));}}>Auto detect again</button>}

              <select
                name="categoryId"
                value={form.categoryId}
                onChange={handleChange}
                required
              >
                <option value="">Select Category</option>

                {["Fresh","Kitchen","Mart"].map(name=>{
                  const rows=choices.filter(category=>shelfFor(category.name,category.department)===name);
                  return rows.length>0 && <optgroup key={name} label={name}>
                    {rows.map(category=><option key={category._id} value={category._id}>{category.name}</option>)}
                  </optgroup>;
                })}
              </select>
            </div>

            <div className="pi-field">
              <label>Subcategory</label>

              <select
                name="subCategoryId"
                value={form.subCategoryId}
                onChange={handleChange}
                disabled={!form.categoryId || subCategories.length === 0}
              >
                <option value="">Select Subcategory</option>

                {subCategories.map((category) => (
                  <option key={category._id} value={category._id}>
                    {category.name}
                  </option>
                ))}
              </select>
            </div>

            <section className="pi-photo" aria-label="Product photo">
              <div className="pi-photo-frame">
                {imagePreview ? <TestingMediaImage key={imagePreview} src={imagePreview} alt={form.name || "Product preview"}
                  referrerPolicy="no-referrer" onLoad={()=>setReadyPhoto(imagePreview)}
                  onError={()=>setFailedPhoto(imagePreview)} /> :
                  <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5" aria-hidden="true">
                    <rect x="3" y="4" width="18" height="16" rx="3"/><circle cx="9" cy="10" r="2"/>
                    <path d="m4 18 5-4 3 2 4-5 5 6"/>
                  </svg>}
              </div>
              <div>
                <strong>Product photo</strong>
                <p aria-live="polite">{imageBusy ? "Compressing photos..." : libraryLoading ? "Finding product photos..." : candidate && !imagePreview ? "Photo unavailable. Retry or upload a photo." :
                  pendingPhoto ? "Loading photo..." : imagePreview ?
                  (photoMode==="auto" ? (libraryMatch ? "Central image library - " + libraryMatch.name : suggestion?.label || "Suggested photo") + " - check before saving." : photoMode==="saved" ? "Saved photo" : "Your upload") :
                  photoMode==="auto" ? (form.name.trim() ? "No matching photo yet. Upload your own." : "Try Fresh Apple, Aloo or Tomato.") : "No photo selected."}</p>
                <input hidden ref={upload} type="file" aria-label="Choose product photos" multiple accept="image/jpeg,image/png,image/webp" onChange={handleImageChange}/>
                <div className="pi-photo-buttons">
                  <button type="button" disabled={saving||imageBusy||gallery.length>=4} onClick={()=>upload.current.click()}>{gallery.length ? "Add photos" : "Upload photos"}</button>
                  {(photoMode!=="auto" || failedPhoto) && <button type="button" disabled={saving||imageBusy} onClick={()=>changePhoto("auto")}>Auto photo</button>}
                  {candidate && <button type="button" disabled={saving||imageBusy} onClick={()=>changePhoto("none")}>No photo</button>}
                </div>
                <small>JPG, PNG or WebP. Up to 4 photos.</small>

                {photoMode === "auto" && libraryError && (
                  <p role="status">{libraryError}</p>
                )}

                <div className="pi-gallery-heading">
                  <strong>Product gallery</strong>
                  <span>{gallery.length}/4 photos</span>
                </div>

                <div className="pi-gallery-grid">
                  {gallery.map((src, index) => (
                    <div className="pi-gallery-card" key={src}>
                      <TestingMediaImage
                        src={src}
                        alt={"Product photo " + (index + 1)}
                        loading="lazy"
                      />

                      <span className="pi-gallery-badge">
                        {index === 0 ? "Primary" : "Photo " + (index + 1)}
                      </span>

                      {index !== 0 && (
                        <button
                          type="button"
                          disabled={saving || imageBusy}
                          onClick={() => makePrimary(index)}
                        >
                          Make primary
                        </button>
                      )}

                      <button
                        type="button"
                        className="pi-gallery-remove"
                        disabled={saving || imageBusy}
                        onClick={() => removeGalleryImage(index)}
                      >
                        Remove
                      </button>
                    </div>
                  ))}

                  {Array.from({length: 4 - gallery.length}, (_, index) => (
                    <button
                      key={"empty-" + index}
                      type="button"
                      className="pi-gallery-empty"
                      disabled={saving || imageBusy}
                      onClick={() => upload.current.click()}
                    >
                      <span>+</span>
                      Add photo
                    </button>
                  ))}
                </div>
              </div>
            </section>
          </div>

          <div className="pi-field">
            <label>Description</label>

            <textarea
              name="description"
              value={form.description}
              onChange={handleChange}
              rows="3"
              placeholder="Describe your product..."
            />
          </div>

          {master && <fieldset className="pack-templates">
            <legend>Suggested weights and cuts</legend>
            <p>Starting options for new gram-based listings. Existing store prices and stock stay unchanged.</p>
            {(form.packTemplates || []).map((row,i)=>{
              const patch=updates=>setForm(prev=>({...prev,packTemplates:prev.packTemplates.map((r,j)=>i===j?{...r,...updates}:r)}));
              return <div key={i}>
                <select aria-label={`Pack ${i+1} preparation`} value={row.style} onChange={e=>patch({style:e.target.value})}>
                  {["Whole","Peeled","Diced","Sliced","Chopped","Grated"].map(style=><option key={style}>{style}</option>)}
                </select>
                <input aria-label={`Pack ${i+1} grams`} type="number" min="1" max="25000" required value={row.grams}
                  onChange={e=>patch({grams:e.target.value===""?"":Number(e.target.value)})}/> g
                <button type="button" onClick={()=>setForm(prev=>({...prev,packTemplates:prev.packTemplates.filter((_,j)=>j!==i)}))}>Remove</button>
              </div>;
            })}
            <button type="button" disabled={form.packTemplates?.length>=12} onClick={()=>setForm(prev=>({...prev,
              packTemplates:[...(prev.packTemplates || []),{style:"Whole",grams:500}]}))}>+ Add pack</button>
          </fieldset>}
          <h3 className="pi-form-section-title">Product identification</h3>
          {["sku","barcode","hsn"].map(key=><label className="pi-field" key={key}>{key.toUpperCase()}
            <input name={key} value={form[key]||""} maxLength={key==="hsn"?12:80} onChange={handleChange}/>
          </label>)}
          <h3 className="pi-form-section-title">Supplier & licence details (optional)</h3>
          <div className="pi-field">
            <label>Supplier / shop / manufacturer name</label>
            <input name="supplierName" value={form.supplierName || ""} onChange={handleChange} maxLength={150} placeholder="Registered business name" />
          </div>
          <div className="pi-field">
            <label>Licence type</label>
            <input name="licenceType" value={form.licenceType || ""} onChange={handleChange} maxLength={80} placeholder="e.g. FSSAI, trade licence" />
          </div>
          <div className="pi-field">
            <label>Licence / registration number</label>
            <input name="licenceNumber" value={form.licenceNumber || ""} onChange={handleChange} maxLength={100} placeholder="Enter registration number" />
            <small>Recorded for internal reference; not independently verified.</small>
          </div>

          {/* PRODUCT TYPE */}

          <button type="button" className="st-link" aria-expanded={advanced} onClick={()=>setAdvanced(!advanced)}>{advanced?"Hide":"Show"} wholesale, bulk &amp; variant options</button>
          <div hidden={!advanced}>
          <h3 className="pi-form-section-title">Product Type</h3>

          <div className="pi-choice-grid">

            {[
              ["retail", "Retail", "Normal customer sales"],
              ["wholesale", "Wholesale", "Bulk quantity sales"],
              ["both", "Both", "Retail and wholesale"],
            ].map(([value, title, description]) => (
              <label
                key={value}
                className={`pi-choice ${
                  form.productType === value ? "selected" : ""
                }`}
              >
                <input
                  type="radio"
                  name="productType"
                  value={value}
                  checked={form.productType === value}
                  onChange={handleChange}
                />

                <strong>{title}</strong>
                <span>{description}</span>
              </label>
            ))}

          </div>

          {/* PRICING MODE */}

          <h3 className="pi-form-section-title">Pricing System</h3>

          <div className="pi-field pi-pricing-select">
            <label>Pricing Mode</label>

            <select
              disabled name="pricingMode"
              value={form.pricingMode}
              onChange={handleChange}
            >
              <option value="single">Single Pricing</option>

            </select>
          </div>

          </div>
          </fieldset>
          <h3 className="pi-form-section-title">{master?"Reference price and pack":"Price & stock"}</h3>

          {form.pricingMode !== "variants" && (
            <>
              <div className="pi-form-grid">

                <div className="pi-field">
                  <label>Purchase Price (₹)</label>

                  <input
                    type="number"
                    disabled={master} name="purchasePrice"
                    min="0"
                    step="0.01"
                    value={form.purchasePrice}
                    onChange={handleChange}
                    placeholder="Purchase cost"
                  />
                </div>

                <div className="pi-field">
                  <label>Selling Price (₹) *</label>

                  <input
                    type="number"
                    name="price"
                    min="0"
                    step="0.01"
                    value={form.price}
                    onChange={handleChange}
                    placeholder="Selling price"
                    required
                  />
                </div>

                <div className="pi-field">
                  <label>Original Price (₹)</label>

                  <input
                    type="number"
                    name="originalPrice"
                    min="0"
                    step="0.01"
                    value={form.originalPrice}
                    onChange={handleChange}
                    placeholder="Optional MRP"
                  />
                </div>

                <div className="pi-field">
                  <label>Unit</label><datalist id="pack-units">{["1 kg","500 g","250 g","1 pc","1 bunch","250 ml","1 L","1 box"].map(u=><option key={u}>{u}</option>)}</datalist>

                  <input
                    readOnly={Boolean(editingId)} name="unit" list="pack-units" required
                    value={form.unit}
                    onChange={handleChange}
                    placeholder="Example: 1 kg"
                  />
                </div>

                <div className="pi-field">
                  <label>Available Stock</label>

                  <input
                    type="number"
                    disabled={master} name="stock"
                    min="0"
                    value={form.stock}
                    onChange={handleChange}
                  />
                </div>

                <div className="pi-field">
                  <label>Minimum Order Quantity</label>

                  <input
                    type="number"
                    name="minOrderQuantity"
                    min="1"
                    value={form.minOrderQuantity}
                    onChange={handleChange}
                  />
                </div>

              </div>

              {form.purchasePrice !== "" && form.price !== "" && <div className="pi-profit-preview">
                Estimated Profit Per Unit:
                <strong>
                  {" "}
                  {formatPrice(
                    calculateProfit(
                      form.purchasePrice,
                      form.price
                    )
                  )}
                </strong>
              </div>}
            </>
          )}

          {/* BULK PRICING */}

          {form.pricingMode === "tiered" && (
            <div className="pi-tier-section">
              <div className="pi-section-heading">
                <div>
                  <h3>Bulk Price Tiers</h3>
                  <p>Set different prices for different quantities.</p>
                </div>

                <button
                  type="button"
                  className="pi-secondary-btn"
                  onClick={addBulkTier}
                >
                  + Add Price Tier
                </button>
              </div>

              {form.bulkPriceTiers.map((tier, index) => (
                <div className="pi-tier-row" key={index}>

                  <div className="pi-field">
                    <label>Minimum Quantity</label>
                    <input
                      type="number"
                      min="1"
                      value={tier.minQuantity}
                      onChange={(e) =>
                        updateBulkTier(
                          index,
                          "minQuantity",
                          e.target.value
                        )
                      }
                    />
                  </div>

                  <div className="pi-field">
                    <label>Maximum Quantity</label>
                    <input
                      type="number"
                      min="1"
                      placeholder="No limit"
                      value={tier.maxQuantity ?? ""}
                      onChange={(e) =>
                        updateBulkTier(
                          index,
                          "maxQuantity",
                          e.target.value
                        )
                      }
                    />
                  </div>

                  <div className="pi-field">
                    <label>Price (₹)</label>
                    <input
                      type="number"
                      min="0"
                      step="0.01"
                      value={tier.price}
                      onChange={(e) =>
                        updateBulkTier(
                          index,
                          "price",
                          e.target.value
                        )
                      }
                    />
                  </div>

                  <button
                    type="button"
                    className="pi-remove-btn"
                    onClick={() => removeBulkTier(index)}
                  >
                    Remove
                  </button>

                </div>
              ))}
            </div>
          )}

          {/* VARIANTS */}

          {form.pricingMode === "variants" && (
            <div className="pi-variant-section">

              <div className="pi-section-heading">
                <div>
                  <h3>Product Variants / Pack Sizes</h3>
                  <p>
                    Example: 1 kg, 5 kg, 10 kg and 25 kg.
                  </p>
                </div>

                <button
                  type="button"
                  className="pi-secondary-btn"
                  onClick={addVariant}
                >
                  + Add Variant
                </button>
              </div>

              {form.variants.map((variant, index) => (
                <div className="pi-variant-card" key={index}>

                  <div className="pi-variant-heading">
                    <h4>Variant {index + 1}</h4>

                    <button
                      type="button"
                      className="pi-remove-btn"
                      onClick={() => removeVariant(index)}
                    >
                      Remove
                    </button>
                  </div>

                  <div className="pi-form-grid">

                    <div className="pi-field">
                      <label>Variant Name *</label>

                      <input
                        value={variant.name}
                        onChange={(e) =>
                          updateVariant(index, "name", e.target.value)
                        }
                        placeholder="Apple 1 kg"
                      />
                    </div>

                    <div className="pi-field">
                      <label>SKU</label>

                      <input
                        value={variant.sku}
                        onChange={(e) =>
                          updateVariant(index, "sku", e.target.value)
                        }
                        placeholder="Optional SKU"
                      />
                    </div>

                    <div className="pi-field">
                      <label>Unit</label>

                      <input
                        value={variant.unit}
                        onChange={(e) =>
                          updateVariant(index, "unit", e.target.value)
                        }
                        placeholder="1 kg"
                      />
                    </div>

                    <div className="pi-field">
                      <label>Purchase Price (₹)</label>

                      <input
                        type="number"
                        min="0"
                        step="0.01"
                        value={variant.purchasePrice}
                        onChange={(e) =>
                          updateVariant(
                            index,
                            "purchasePrice",
                            e.target.value
                          )
                        }
                      />
                    </div>

                    <div className="pi-field">
                      <label>{master?"Reference price":"Selling price"} (₹) *</label>

                      <input
                        type="number"
                        min="0"
                        step="0.01"
                        value={variant.price}
                        onChange={(e) =>
                          updateVariant(index, "price", e.target.value)
                        }
                      />
                    </div>

                    <div className="pi-field">
                      <label>Original Price (₹)</label>

                      <input
                        type="number"
                        min="0"
                        step="0.01"
                        value={variant.originalPrice}
                        onChange={(e) =>
                          updateVariant(
                            index,
                            "originalPrice",
                            e.target.value
                          )
                        }
                      />
                    </div>

                    <div className="pi-field">
                      <label>Stock</label>

                      <input
                        type="number"
                        min="0"
                        value={variant.stock}
                        onChange={(e) =>
                          updateVariant(index, "stock", e.target.value)
                        }
                      />
                    </div>

                  </div>

                  <div className="pi-profit-preview">
                    Estimated Profit:
                    <strong>
                      {" "}
                      {formatPrice(
                        calculateProfit(
                          variant.purchasePrice,
                          variant.price
                        )
                      )}
                    </strong>
                  </div>

                </div>
              ))}

              {form.variants.length === 0 && (
                <div className="pi-empty">
                  No variants added yet.
                </div>
              )}

            </div>
          )}


          {!master && canManageProducts && (
            <AdvancedProductConfig
              key={branchId + ":" + (editingId || "new")}
              branchId={branchId}
            />
          )}

          {/* PRODUCT FLAGS */}


          <h3 className="pi-form-section-title">Product Labels</h3>

          <div className="pi-checkbox-grid">

            <label>
              <input
                type="checkbox"
                name="isSpecial"
                checked={form.isSpecial}
                onChange={handleChange}
              />
              Special Product
            </label>

            <label>
              <input
                type="checkbox"
                name="isDemanding"
                checked={form.isDemanding}
                onChange={handleChange}
              />
              Popular / Demanding
            </label>

            <label>
              <input
                type="checkbox"
                name="isOnOffer"
                checked={form.isOnOffer}
                onChange={handleChange}
              />
              On Offer
            </label>

          </div>

          <aside className="pi-store-preview" aria-label="Customer preview">
            {imagePreview && <TestingMediaImage src={imagePreview} alt="" />}
            <div>
              <small>{selectedMain ? `${storefrontService} / ${selectedMain.name}` : "Select a main category"}</small>
              <strong>{form.name.trim() || "Product name"}</strong>
              <span>{previewPrice !== "" && previewPrice != null ? `₹${previewPrice}` : "Set price"} · {form.unit}</span>
            </div>
            <b>{Number(form.stock) > 0 ? `${form.stock} in stock` : "Hidden until stock is added"}</b>
          </aside>

          {/* ACTIONS */}

          {error && <p role="alert">{error}</p>}
          <div className="pi-form-actions">

            <button
              type="submit"
              className="pi-primary-btn"
              disabled={saving || imageBusy}
            >
              {saving
                ? "Saving..."
                : editingId
                ? "Update Product"
                : master ? "Save master product" : "Submit for approval"}
            </button>

            {!editingId && <button type="submit" value="again" className="st-btn" disabled={saving || imageBusy}>{master?"Save & add another":"Request & add another"}</button>}
            {editingId && (
              <button
                type="button"
                className="pi-cancel-btn"
                onClick={()=>{resetForm();setShowForm(false);if(startAdd) onChangeTab("inventory")}}
              >
                Cancel
              </button>
            )}

          </div>

        </form>
      </div>}

      {!showForm && <div className="pi-card">

        <div className="pi-section-heading">
          <div>
            <h2>{counters.find(([key])=>key===stockFilter)?.[1]} {!pending && !listError && ("("+filteredProducts.length+")")}</h2>
            <p>{department==="All"?"All departments":department}</p>
          </div>

          <button
            type="button"
            className="pi-secondary-btn"
            disabled={pending}
            onClick={async()=>{setRefreshing(true);try{await fetchProducts()}finally{setRefreshing(false)}}}
          >
            <Icon name="refresh"/> {pending?"Loading…":"Refresh"}
          </button>
        </div>

        <div className="pi-toolbar">

          <input
            type="search"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            aria-label="Search inventory" placeholder="Name, SKU, barcode or category"
          />

          <select
            aria-label="Product type" value={filterType}
            onChange={(e) => setFilterType(e.target.value)}
          >
            <option value="all">All Product Types</option>
            <option value="retail">Retail</option>
            <option value="wholesale">Wholesale</option>
            <option value="both">Both</option>
          </select>

        </div>

        {(department!=="All" || search || stockFilter || filterType!=="all") &&
          <button className="st-link" type="button" onClick={resetFilters}>Clear all filters</button>}
        {pending ? (
          <div className="pi-empty" role="status">Loading products…</div>
        ) : listError ? (
          <div className="pi-message error" role="alert">{listError} Use Refresh to retry.</div>
        ) : filteredProducts.length === 0 ? (
          <div className="pi-empty">
            <h3>{products.length ? "No matching products" : "No products yet"}</h3>
            <p>{products.length ? "Change your search or clear the filters." : "Products will appear here when added."}</p>
          </div>
        ) : (
          <div className="pi-table-wrapper">

            <table className="pi-table">

              <thead>
                <tr>
                  <th>Product</th>
                  <th>Category</th>
                  <th>Type</th>
                  <th>Pricing</th>
                  <th>{master ? "Reference price" : "Selling Price"}</th>
                  <th>{master ? "Review" : "Stock"}</th>
                  <th>Actions</th>
                </tr>
              </thead>

              <tbody>
                {filteredProducts.map((product) => (
                  <tr key={product._id}>

                    <td>
                      <div className="pi-product-cell">

                        {product.image ? (
                          <TestingMediaImage
                            src={product.image}
                            alt={product.name}
                          />
                        ) : (
                          <div className="pi-product-placeholder">
                            </div>
                        )}

                        <div><strong>{product.name}</strong>
                          {product.reviewState && <small className="review-state">{product.reviewState} · {product.unit}</small>}
                          {product.storeEnabled===false && <small>Paused at this store</small>}
                          {master && product.requestedBranch?.branchName && <small>{product.requestedBranch.branchName}</small>}
                        </div>
                      </div>
                    </td>

                    <td>{product.category}</td>

                    <td>
                      <span className="pi-badge">
                        {product.productType || "Retail"}
                      </span>
                    </td>

                    <td>
                      {product.pricingMode || "Single"}
                    </td>

                    <td><span className="mobile-sort">{master?"Reference ":"Price "}</span>{formatPrice(product.price)}</td>

                    <td>
                      <span
                        className={
                          !master && Number(product.stock || 0) <= 5
                            ? "pi-stock-low"
                            : "pi-stock-normal"
                        }
                      >
                        {master ? product.reviewState : product.stockUnit==="GRAM" ? product.stock+" g" : product.stock}
                      </span>
                    </td>

                    <td>
                      <div className="pi-table-actions">
                        {(master || !product.reviewState) && <button type="button" className="pi-edit-btn" disabled={!canManageProducts || saving} onClick={()=>handleEdit(product)}>Edit</button>}
                        {master ? (product.reviewState==="PENDING"?["approve","reject"]:product.reviewState==="APPROVED"?["disable"]:product.reviewState==="DISABLED"?["enable"]:[]).map(action=>
                          <button key={action} type="button" className="st-btn" disabled={saving} onClick={()=>review(product,action)}>{action}</button>
                        ) : product.reviewState ? <small>{product.reviewState==="APPROVED"?"Edit in Shared product":"Super Admin review"}</small> :
                          <button type="button" className="pi-delete-btn" disabled={!canManageProducts} onClick={()=>handleDelete(product)}>Delete</button>}
                      </div>
                    </td>

                  </tr>
                ))}
              </tbody>

            </table>

          </div>
        )}

      </div>}

    </section>
  );
}

export default ProductInventory;
async function demoUploadImage(image) {
  if (image.startsWith("data:image/jpeg;base64,")) return image;
  const response = await fetch(image);
  if (!response.ok) throw Error("Sample photo unavailable.");
  const photo = await response.blob();
  if (photo.type !== "image/jpeg") throw Error("Invalid sample photo.");
  return new Promise((resolve,reject)=>{
    const reader = new FileReader();
    reader.onload = () => resolve(reader.result);
    reader.onerror = () => reject(reader.error);
    reader.readAsDataURL(photo);
  });
}

function DemoRequests({refresh,endpoint,categories,branchId,token}) {
  const [rows,setRows]=useState([]);
  const [results,setResults]=useState({});
  const [busy,setBusy]=useState(false);
  const [error,setError]=useState("");
  const submit=async()=>{
    setBusy(true);
    setError("");
    const headers={Authorization:"Bearer "+token,"X-Store-Id":branchId};
    try {
      const response=await fetch(endpoint+"/admin/all",{headers,cache:"no-store"});
      const current=await response.json();
      if(!response.ok || !Array.isArray(current.products)) throw Error("Cannot verify existing products.");
      for(const row of rows) {
        const report=message=>setResults(prev=>({...prev,[row.sku]:message}));
        if(results[row.sku]==="Submitted") continue;
        if(current.products.some(p=>p.sku===row.sku || p.name.trim().toLowerCase()===row.name.toLowerCase())) {
          report("Already listed");
          continue;
        }
        const category=categories.find(c=>c.name===row.category);
        if(!category){report("Category unavailable");continue;}
        const image = await demoUploadImage(row.image);
        const payload={...initialForm,...row,image,categoryId:category._id,images:[image],
          description:row.description || "Demo listing for Chaibasa store testing.",originalPrice:row.originalPrice ?? row.price,isOnOffer:row.originalPrice>row.price,
          sellerType:"ORGANIGO",sellerId:null};
        report("Sending…");
        const saved=await fetch(endpoint,{method:"POST",headers:{...headers,"Content-Type":"application/json"},body:JSON.stringify(payload)});
        const data=await saved.json();
        if(!saved.ok || !data.success) {
          report(data.message || "Request failed");
          if(saved.status!==400) break;
          continue;
        }
        report("Submitted");
        notifyCatalogChange();
      }
    } catch(e) { setError("Stopped. Check the product list before retrying. "+e.message); }
    finally { setBusy(false); await refresh(); }
  };
  return <details style={{padding:"12px 0"}}>
    <summary style={{cursor:"pointer"}}>Chaibasa demo catalogue</summary>
    <p>Test prices and pack counts. Existing products are skipped. Approval is required.</p>
    {!rows.length ? <button type="button" onClick={async()=>setRows([...(await import("./chaibasaDemo.json")).default.filter(p=>p.name!=="Apple & banana pack"),...(await import("./produceDemo.json")).default,...(await import("./marketPacks.json")).default])}>Preview sample packs</button> :
      <><button type="button" disabled={busy || !categories.length} onClick={submit}>{busy?"Submitting…":"Request missing demo packs"}</button>
      <p role="status">{Object.values(results).filter(s=>s==="Submitted").length} submitted · {rows.length} samples</p>
      {rows.map(r=><div key={r.sku} style={{display:"flex",alignItems:"center",gap:12,paddingBlock:8,borderBottom:"1px solid #ddd"}}>
        <TestingMediaImage width="56" height="56" style={{objectFit:"contain"}} loading="lazy" decoding="async" src={r.image} alt=""/>
        <div>{r.name} · {r.unit}<br/>{r.category} · ₹{r.price} · {r.stock} packs<br/><strong>{results[r.sku]}</strong></div>
      </div>)}</>}
    {error && <p role="alert">{error}</p>}
  </details>;
}

const freshSamples=[
  ["Papaya",35,21,70,["Diced","Sliced"]],
  ["Pineapple",55,34,55,["Diced","Sliced"]],
  ["Potato",20,13,85,["Diced","Sliced","Chopped"]],
  ["Carrot",32,20,85,["Sliced","Chopped","Grated"]],
  ["Red Onion",24,16,90,["Sliced","Chopped","Diced"]],
  ["Bottle Gourd",25,15,80,["Diced","Chopped","Grated"]],
  ["Okra",36,24,90,["Sliced","Chopped"],false],
  ["Spinach",30,18,75,["Chopped"],false],
  ["Apple",65,42,85,["Sliced","Diced"]]
];
function ProduceSetup({products,token}){
  const [busy,setBusy]=useState(false);
  const [status,setStatus]=useState("");
  const rows=freshSamples.map(([name],i)=>products.find(p=>p.name===name && p.sku==="DEMO-CHAIBASA-"+(18+i)
    && p.reviewState==="APPROVED" && p.requestedBranch?._id));
  if(!rows.some(Boolean))return null;
  async function configure(){
    setBusy(true);
    const request=async(path,body)=>{
      const response=await fetch(API_BASE_URL+"/api/commerce/"+path,{
        method:body?"PUT":"GET",headers:{Authorization:"Bearer "+token,"Content-Type":"application/json"},
        body:body?JSON.stringify(body):undefined});
      const result=await response.json();
      if(!response.ok)throw Error(result.message||"Could not update rates.");
      return result;
    };
    try{
      const {stores}=await request("stores");
      const store=stores.find(s=>s.name.endsWith("CHAIBASA001"));
      if(!store || !rows.every(r=>r?.requestedBranch?._id===store.id))throw Error("Check store and approvals first.");
      let saved=0;
      for(const [i,row] of rows.entries()){
        const [,half,cost,yieldPercent,cuts,peel=true]=freshSamples[i];
        const path=store.id+"/rates/"+row._id;
        const current=await request(path);
        if(current.quantity || current.packs?.length || !current.enabled)continue;
        const pack=(style,grams,base,fee,minutes)=>({style,grams,basePaise:base*100,feePaise:fee*100,
          yieldPercent:style==="Whole"?100:yieldPercent,minutes,bulkMin:3,bulkOffPaise:200});
        const base=Math.ceil(half*50/yieldPercent);
        const packs=[pack("Whole",500,half,0,0),pack("Whole",1000,half*2,0,0),
          ...(peel?[pack("Peeled",250,base,5,3)]:[]),...cuts.map(c=>pack(c,250,base,10,5))];
        await request(path,{revision:current.revision,quantity:12000,enabled:true,purchasePaise:cost*200,
          sellingPaise:half*100,mrpPaise:half*100,packs});
        saved++;
        notifyCatalogChange();
      }
      setStatus(saved+" updated. Existing stock and packs skipped.");
    }catch(e){setStatus(e.message);}finally{setBusy(false);}
  }
  return <details className="catalog-defaults"><summary>Chaibasa fresh demo rates</summary>
    <p>12 kg each. Whole 500 g and 1 kg. Prepared 250 g with ₹5 peeling or ₹10 cutting included. Save ₹2 each on 3+ matching packs.</p>
    {freshSamples.map(([name,half],i)=><p key={name}>{name} · ₹{half}/500 g · {rows[i]?"Approved":"Awaiting approval"}</p>)}
    <button type="button" disabled={busy||!rows.every(Boolean)} onClick={configure}>Set up empty demo listings</button>
    <p role="status">{status}</p>
  </details>;
}
