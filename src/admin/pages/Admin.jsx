import PushCentre from "./PushCentre";
import VendorDesk from "./VendorDesk";
import RiderRates from "./RiderRates";
import KitchenManagement from "../features/kitchen/pages/KitchenManagement";
import {SupportInbox} from "../../components/SupportConversation";
import OrderUpdates from "../../components/OrderUpdates";
import { useRef } from "react";
import { summarizeOrders } from "../utils/orderSummary.mjs";
import RiderManagement from "./RiderManagement";
import StoreManagementCentre from "../features/stores/pages/StoreManagementCentre";
import OrganizationManagement from "../features/organization/pages/OrganizationManagement";
import CityManagement from "../features/cities/pages/CityManagement";
// =============================================
// ORGANIGO - ADMIN PANEL
// =============================================

import { useState, useEffect, useCallback } from "react";
import Operations from "../Operations";
import Dispatch from "./Dispatch";
import { showOperations, showOperationsDashboard } from "../utils/workspaceAccess.mjs";
import Workspace from "../Workspace";
import "../../styles/admin/MobileWorkspace.css";
import {
  canAccessTab,
  hasPermission,
  roleLabel
} from "../utils/employeePermissions.mjs";
import {adminPath,adminTab} from "../routes.mjs";
import { useNavigate, useLocation } from "react-router-dom";

import API_BASE_URL from "../../services/api";
import {
  getToken,
  getUser,
  clearSession,
} from "../../utils/auth";

import "../../styles/admin/Admin.css";
import "../../styles/admin/Admin.responsive.css";
import Payments from "./Payments";
import FinanceCentre from "../features/finance/pages/FinanceCentre";
import DepartmentDashboard from "./DepartmentDashboard";
import "../../styles/admin/StoreAdmin.css";

// =============================================
// ADMIN COMPONENTS
// =============================================

import AdminLayout from "../components/AdminLayout";

// =============================================
// ADMIN PAGES
// =============================================

import Dashboard, {AnalyticsPage} from "./Dashboard";
import CatalogReport from "./CatalogReport";
import ProductInventory from "./ProductInventory";
import CustomerOrders from "./CustomerOrders";
import StoreCommerce, {MasterRates} from "./StoreCommerce";
import {CustomerDirectory, SystemHealth} from "./OwnerTools";
import "../../styles/admin/OwnerTools.css";
import "../../styles/admin/SuperAdminV2.css";
import DeliverySettings from "./DeliverySettings";
import AboutOrganigo from "./AboutOrganigo";
import BrandManagement from "./BrandManagement";
import WebsiteManagement from "../features/website/pages/WebsiteManagement";
import SecurityCentre from "../features/security/pages/SecurityCentre";
import CategoryManagement from "./CategoryManagement";
import ProductImageLibrary from "./ProductImageLibrary";

// =============================================
// API CONFIGURATION
// =============================================

const API_URL = `${API_BASE_URL}/api`;

// =============================================
// DEFAULT DELIVERY SETTINGS
// =============================================

const defaultDeliverySettings = {
  businessName: "ORGANIGO",
  address: "",
  city: "Chaibasa",
  state: "Jharkhand",
  pincode: "",
  latitude: "22.5504",
  longitude: "85.8025",
  radius: "10",
  active: true,
};

// =============================================
// GET SAVED DELIVERY SETTINGS
// =============================================

function getSavedDeliverySettings() {
  try {
    const saved = JSON.parse(
      localStorage.getItem("organigoDeliverySettings") || "null"
    );

    return saved
      ? { ...defaultDeliverySettings, ...saved }
      : defaultDeliverySettings;
  } catch {
    return defaultDeliverySettings;
  }
}

// =============================================
// IST DATE HELPER
// =============================================



// =============================================
// ADMIN COMPONENT
// =============================================

function Admin() {
  return <Workspace panel={Panel}/>;
}

function Panel({
  panelLabel,stores,partner,franchise,switcher,
  permissions = [],employeeRole
}) {
  const navigate = useNavigate();

  // ===========================================
  // AUTHENTICATION
  // ===========================================

  const token = getToken();
  const currentUser = {
    ...getUser(),
    panelLabel,
    operations:!partner && !franchise && Boolean(stores),
    employeeRole: roleLabel(employeeRole)
  };

  const currentRole = currentUser.role;
  const platformAdmin = currentRole === "superadmin";

  const canViewOrders = platformAdmin ||
    hasPermission(permissions, "VIEW_ORDERS");

  const canManageOrders = platformAdmin ||
    hasPermission(permissions, "MANAGE_ORDERS");

  const canManageDelivery =
    hasPermission(permissions, "MANAGE_DELIVERY");

  const canViewOperations = (canViewOrders || hasPermission(permissions,"MANAGE_INVENTORY")) && showOperations(
    stores?.[0]?.managementMode,
    permissions
  );

  const canViewOperationsDashboard =
    !partner && !franchise
      ? showOperationsDashboard(permissions)
      : canViewOperations;

  const canViewRiders =
    platformAdmin || canManageDelivery;

  const canAddProducts =
    canAccessTab("add", permissions, platformAdmin);

  const isAdmin =
    Boolean(token) &&
    ["admin", "superadmin"].includes(currentUser?.role);

  // ===========================================
  // NAVIGATION
  // ===========================================

  const {pathname,search}=useLocation();
  const root="/"+pathname.split("/")[1];
  const activeTab=adminTab(root,pathname);
  const [sidebarOpen, setSidebarOpen] = useState(false);

  useEffect(() => {
    if (!isAdmin) {
      navigate("/admin-login", { replace: true });
    }
  }, [isAdmin, navigate]);

  const service=new URLSearchParams(search).get("service")||"";
  const changeTab = (tab, selected = "") => {
    if (!canAccessTab(tab, permissions, platformAdmin)) return;
    navigate(adminPath(root,tab)+(selected?"?service="+encodeURIComponent(selected):""));
    window.scrollTo(0,0);

    setSidebarOpen(false);
  };

  // ===========================================
  // LOGOUT
  // ===========================================

  const logoutAdmin = useCallback(
    (message) => {
      clearSession();

      navigate(root+"/login", {
        replace: true,
        state: { message },
      });
    },
    [navigate,root]
  );


  const secureManualLogout = async () => {
    const activeToken = getToken();
    const activeUser = getUser();

    if (["superadmin", "admin"].includes(activeUser?.role) && activeToken) {
      try {
        const response = await fetch(
          API_URL + "/auth/admin-session/logout",
          {
            method: "POST",
            headers: {
              Authorization: "Bearer " + activeToken
            },
            cache: "no-store",
            signal: AbortSignal.timeout(10000)
          }
        );

        if (!response.ok && response.status !== 401) {
          throw new Error("Session revocation failed");
        }
      } catch {
        window.alert(
          "Secure logout could not be confirmed. Please retry."
        );
        return;
      }
    }

    if (getToken() === activeToken) {
      logoutAdmin("You have logged out successfully.");
    }
  };

  // ===========================================
  // DELIVERY SETTINGS
  // ===========================================

  const [deliverySettings, setDeliverySettings] = useState(
    getSavedDeliverySettings
  );

  const [gateway,setGateway] = useState(false);
  const [delivery,setDelivery] = useState(null);
  const [settingsBusy,setSettingsBusy] = useState(false);
  const [settingsMessage, setSettingsMessage] = useState("");

  // ===========================================
  // HANDLE DELIVERY SETTINGS CHANGE
  // ===========================================

  useEffect(() => {
    if (!isAdmin) return;
    const controller = new AbortController();
    const opt = {signal:controller.signal};
    fetch(API_URL+"/orders/payment-options",opt).then(r=>r.json()).then(d=>setGateway(d.sandbox === true)).catch(()=>{});
    fetch(API_URL+"/delivery-settings/admin",{...opt,headers:{Authorization:"Bearer "+token}}).then(r=>r.json()).then(({settings})=>{
      const values = {latitude:settings.hubLatitude,longitude:settings.hubLongitude,radius:settings.deliveryRadiusKm,active:settings.isDeliveryActive,
        businessName:settings.storeName, address:settings.address || "",city:settings.city || "Chaibasa",state:settings.state || "Jharkhand",pincode:settings.pincode || ""};
      setDelivery(values);
      setDeliverySettings(values);
    }).catch(()=>{ if (!controller.signal.aborted) setSettingsMessage("Could not load delivery settings. Reload the page to retry."); });
    return ()=>controller.abort();
  },[isAdmin,token]);

  const handleDeliveryChange = (e) => {
    const { name, value, type, checked } = e.target;

    setDeliverySettings((previous) => ({
      ...previous,
      [name]: type === "checkbox" ? checked : value,
    }));

    setSettingsMessage("");
  };

  // ===========================================
  // SAVE DELIVERY SETTINGS
  // ===========================================

  const saveDeliverySettings = async (e) => {
    e.preventDefault();

    const latitude = Number(deliverySettings.latitude);
    const longitude = Number(deliverySettings.longitude);
    const radius = Number(deliverySettings.radius);

    if (
      !deliverySettings.address.trim() ||
      !deliverySettings.city.trim() ||
      !deliverySettings.state.trim()
    ) {
      alert("Please enter the complete hub address.");
      return;
    }

    if (!Number.isFinite(latitude) || latitude < -90 || latitude > 90) {
      alert("Please enter a valid latitude.");
      return;
    }

    if (!Number.isFinite(longitude) || longitude < -180 || longitude > 180) {
      alert("Please enter a valid longitude.");
      return;
    }

    if (!Number.isFinite(radius) || radius < 1 || radius > 100) {
      alert("Please enter a valid delivery radius.");
      return;
    }

    const updatedSettings = {
      ...deliverySettings,
      latitude: String(latitude),
      longitude: String(longitude),
      radius: String(radius),
    };

    if (settingsBusy || !delivery) return;
    setSettingsBusy(true);
    try {
      const response = await fetch(API_URL+"/delivery-settings",{
        method:"PATCH",headers:{"Content-Type":"application/json",Authorization:"Bearer "+token},
        body:JSON.stringify({hubLatitude:latitude,hubLongitude:longitude,deliveryRadiusKm:radius,
          isDeliveryActive:deliverySettings.active,storeName:deliverySettings.businessName,
          address:deliverySettings.address,city:deliverySettings.city,state:deliverySettings.state,pincode:deliverySettings.pincode})
      });
      const data=await response.json();
      if (!response.ok || !data.success) throw new Error(data.message || "Unable to save settings.");
      setDelivery(updatedSettings);
      setDeliverySettings(updatedSettings);
      localStorage.setItem("organigoDeliverySettings",JSON.stringify({latitude,longitude,radius,active:updatedSettings.active}));
      window.dispatchEvent(new Event("organigoDeliverySettingsUpdated"));
      setSettingsMessage("Delivery settings saved.");
    } catch(err) { setSettingsMessage(err.message); }
    finally { setSettingsBusy(false); }
  };



  // ===========================================
  // ORDERS STATE
  // ===========================================

  const [allOrders, setOrders] = useState([]);
  const [ordersLoading, setOrdersLoading] = useState(true);
  const [ordersError, setOrdersError] = useState("");

  // ===========================================
  // RIDER MANAGEMENT STATE
  // ===========================================

  const [catalogStore, setCatalogStore] = useState("");
  const [riders, setRiders] = useState([]);
  const [ridersLoading, setRidersLoading] = useState(false);
  const [assigningOrder, setAssigningOrder] = useState("");

  // ===========================================
  // FETCH ORDERS
  // ===========================================

  const sequence = useRef(0);
  const inFlight = useRef(false);
  const fetchOrders = useCallback(async (silent = false) => {
    if (!canViewOrders) {
      setOrders([]);
      setOrdersLoading(false);
      return;
    }
    if (silent === true && inFlight.current) return;
    const request = ++sequence.current;
    if (!token || !["admin", "superadmin"].includes(currentRole)) {
      setOrdersError("Please log in with an Admin account.");
      setOrders([]);
      return;
    }

    inFlight.current = true;
    try {
      if (silent !== true) setOrdersLoading(true);
      setOrdersError("");

      // V1481_ADMIN_REFRESH
      const response = await fetch(`${API_URL}/orders`, {
        cache: "no-store",
        signal: AbortSignal.timeout(15000),
        headers: {
          Authorization: `Bearer ${token}`,
        },
      });

      const data = await response.json();
      if (
        request !== sequence.current ||
        getToken() !== token
      ) return;

      if (response.status === 401) {
        logoutAdmin(
          data.message || "Your session has expired. Please log in again."
        );
        return;
      }

      if (!response.ok || !data.success) {
        if (response.status === 403) {
          setOrders([]);
        }
        throw new Error(data.message || "Unable to fetch orders.");
      }

      setOrders(Array.isArray(data.orders) ? data.orders : []);
    } catch (error) {
      if (
        request !== sequence.current ||
        getToken() !== token
      ) return;

      console.error("Fetch Orders Error:", error);
      setOrdersError(error.message);
    } finally {
      if (request === sequence.current) {
        inFlight.current = false;
        setOrdersLoading(false);
      }
    }
  }, [token, currentRole, logoutAdmin, canViewOrders]);

  // ===========================================
  // REFRESH DASHBOARD
  // ===========================================

  const refreshDashboard = useCallback(async () => {
    await fetchOrders();
  }, [fetchOrders]);

  // ===========================================
  // FETCH ACTIVE RIDERS
  // ===========================================

  const fetchRiders = useCallback(async () => {
    if (!canViewRiders) {
      setRiders([]);
      return;
    }
    if (!token || !["admin", "superadmin"].includes(currentRole)) {
      return;
    }

    try {
      setRidersLoading(true);

      const response = await fetch(`${API_URL}/orders/riders`, {
        headers: {
          Authorization: `Bearer ${token}`,
        },
      });

      const data = await response.json();

      if (response.status === 401) {
        logoutAdmin(
          data.message || "Your session has expired. Please log in again."
        );
        return;
      }

      if (!response.ok || !data.success) {
        throw new Error(data.message || "Unable to load delivery riders.");
      }

      setRiders(Array.isArray(data.riders) ? data.riders : []);
    } catch (error) {
      console.error("Fetch Riders Error:", error);
      alert(error.message || "Unable to load delivery riders.");
    } finally {
      setRidersLoading(false);
    }
  }, [token, currentRole, logoutAdmin, canViewRiders]);

  // ===========================================
  // ASSIGN RIDER TO ORDER
  // ===========================================

  const assignRider = async (orderId, riderId) => {
    if (!canManageDelivery) return;
    if (!riderId) return;

    try {
      setAssigningOrder(orderId);

      const response = await fetch(
        `${API_URL}/orders/${encodeURIComponent(orderId)}/assign-rider`,
        {
          method: "PATCH",
          headers: {
            "Content-Type": "application/json",
            Authorization: `Bearer ${token}`,
          },
          body: JSON.stringify({ riderId }),
        }
      );

      const data = await response.json();

      if (response.status === 401) {
        logoutAdmin(
          data.message || "Your session has expired. Please log in again."
        );
        return;
      }

      if (!response.ok || !data.success) {
        throw new Error(data.message || "Unable to assign delivery rider.");
      }

      if (data.order) {
        ++sequence.current;
        inFlight.current = false;
        setOrdersLoading(false);
        setOrders((previousOrders) =>
          previousOrders.map((order) =>
            order.orderId === orderId ? data.order : order
          )
        );
      } else {
        await fetchOrders();
      }

      alert("Delivery rider assigned successfully!");
    } catch (error) {
      console.error("Assign Rider Error:", error);
      alert(error.message || "Unable to assign delivery rider.");
    } finally {
      setAssigningOrder("");
    }
  };

  // ===========================================
  // INITIAL ADMIN DATA
  // ===========================================

  useEffect(() => {
    if (isAdmin) {
      const timer = setTimeout(()=>{ fetchOrders(); fetchRiders(); },0);
      return ()=>clearTimeout(timer);
    }
  }, [fetchOrders, fetchRiders, isAdmin]);

  // ===========================================
  // UPDATE ORDER STATUS
  // ===========================================

  const updateOrderStatus = async (orderId, newStatus) => {
    if (!canManageOrders) return;
    if (!token || !["admin", "superadmin"].includes(currentUser?.role)) {
      logoutAdmin("Please log in with an Admin account.");
      return;
    }

    try {
      const response = await fetch(
        `${API_URL}/orders/${encodeURIComponent(orderId)}/status`,
        {
          method: "PATCH",
          headers: {
            "Content-Type": "application/json",
            Authorization: `Bearer ${token}`,
          },
          body: JSON.stringify({ status: newStatus }),
        }
      );

      const data = await response.json();

      if (response.status === 401) {
        logoutAdmin(
          data.message || "Your session has expired. Please log in again."
        );
        return;
      }

      if (!response.ok || !data.success) {
        throw new Error(data.message || "Unable to update order status.");
      }

      setOrders((previousOrders) =>
        previousOrders.map((order) =>
          order.orderId === orderId ? data.order : order
        )
      );

      await fetchOrders();
    } catch (error) {
      console.error("Update Status Error:", error);
      alert(error.message);
      fetchOrders();
    }
  };

  // ===========================================
  // AUTHENTICATION CHECK
  // ===========================================

  if (!isAdmin) return null;
  const orders = stores ? allOrders.filter(o=>stores.some(s=>s._id===o.store?.branchId)) : allOrders;

  // ===========================================
  // DASHBOARD CALCULATIONS
  // ===========================================

  const {
    pendingOrders,
    deliveredOrders,
    totalRevenue,
    todayOrders,
    todaySales
  } = summarizeOrders(orders);

  // ===========================================
  // SIDEBAR MENU
  // ===========================================

  const isSuperAdmin = currentUser.role === "superadmin";

  const menuItems = isSuperAdmin ? [
    {id:"dashboard",label:"Business overview",group:"Workspace"},
    {id:"analytics",label:"Business analytics"},
    {id:"organization",label:"Company & organizations",group:"Company management"},
    {id:"cities",label:"Cities & operations"},
    {id:"store-admins",label:"Stores, managers & teams"},
    {id:"kitchen",label:"Feast & canteen"},
    {id:"vendorOverview",label:"Vendor overview",group:"Vendors & Partners"},
    {id:"vendors",label:"All vendors"},
    {id:"vendorAdd",label:"Add vendor"},
    {id:"vendorPending",label:"Vendor approvals"},
    {id:"vendorDocuments",label:"Document verification"},
    {id:"vendorDetails",label:"Vendor details"},
    {id:"vendorRates",label:"Commission settings"},
    {id:"settlements",label:"Settlement overview"},
    {id:"vendorSuspended",label:"Suspended vendors"},
    {id:"vendorActivity",label:"Vendor activity history"},
    {id:"customers",label:"All customers",group:"Customer management"},
    {id:"push",label:"Notification Centre"},
    {id:"support",label:"Customer support"},
    {id:"orders",label:"Orders",group:"Operations"},
    {id:"riders",label:"Rider management"},
    {id:"delivery",label:"Delivery settings"},
    {id:"master",label:"Master products",group:"Product & catalogue"},
    {id:"categories",label:"Categories & Subcategories"},

    {id:"menus",label:"Restaurant Menus"},
    {id:"variants",label:"Variants & Preparation"},
    {id:"migration",label:"Migration Review"},
    {id:"approvals",label:"Product approvals",group:"Marketplace & approvals"},
    {id:"stockReport",label:"Store Inventory"},
    {id:"subscriptions",label:"DAILY+ subscriptions"},
    {id:"offers",label:"Offers, coupons & fees",group:"Promotions & plans"},
    {id:"finance",label:"Finance overview",group:"Finance & accounts"},
    {id:"payments",label:"Payments & collections"},
    {id:"incentives",label:"Rider incentives"},
    {id:"product-images",label:"Media & Image Library",group:"Website management"},
    {id:"branding",label:"Brand management"},
    {id:"website-management",label:"Website management"},
    {id:"about",label:"About ORGANIGO"},
    {id:"security",label:"Security Centre",group:"Security & system"},
    {id:"monitoring",label:"System health"}
  ] : [
    { id: "dashboard", label: isSuperAdmin ? "Business overview" : partner ? "Partner overview" : franchise ? "Franchise overview" : "Operations dashboard", group: "Workspace" },
    ...(!isSuperAdmin && canViewOperations ? [
      {id:"dispatch",label:"Dispatch desk"},
      {id:"tracking",label:"Live deliveries"}
    ] : []),


    ...(!isSuperAdmin ? [{id:"inventory",label:"Products & stock",group:"Catalogue"}] : []),
    { id: "kitchen", label: "Kitchen Management", group: "Food Services" },
    { id: "orders", label: "Orders", group: "Operations" },
    { id: "riders", label: "Rider Management" },
    { id: "payments", label: "Payments" },
    ...(franchise||permissions.some(p=>["VENDOR_CREATE","VENDOR_VIEW"].includes(p))?[{id:"vendors",label:partner?"My business":"Local vendors"}]:[]),
    ...(partner?[{id:"settlements",label:"My settlements"}]:[]),
    ...(!partner&&!franchise&&permissions.includes("SEND_PUSH")?[{id:"push",label:"Notification Centre"}]:[]),
    { id: "support", label: "Customer support" },

    ...(!isSuperAdmin ? [
      { id: "packing", label: "Packing Desk", group: "Fulfilment" },
      { id: "sales", label: "Sales Reports", group: "Finance & Reports" },
      { id: "accounts", label: "Accounts & Transactions" }
    ] : []),


    { id: "about", label: "About ORGANIGO" }
  ].filter(item =>
    canAccessTab(item.id, permissions, platformAdmin)
  );

  return (
    <AdminLayout
      menuItems={menuItems}
      canAddProducts={!platformAdmin && canAddProducts}
      activeTab={activeTab}
      sidebarOpen={sidebarOpen}
      currentUser={currentUser}
      onChangeTab={changeTab}
      onLogout={() =>
        secureManualLogout()
      }
      onOpenSidebar={() => setSidebarOpen(true)}
      onCloseSidebar={() => setSidebarOpen(false)}
    >
        {canViewOrders && <OrderUpdates role="Admin"
          interval={15000}
          orders={orders}
          ready={!ordersLoading && !ordersError}
          refresh={fetchOrders} />}

      {/* =====================================
          DASHBOARD
      ===================================== */}

      {switcher}
      {activeTab === "dashboard" && !isSuperAdmin &&
        !canViewOperationsDashboard && (
          <section className="employee-workspace-home">
            <h1>{roleLabel(employeeRole)} Workspace</h1>
            <p>Welcome, {currentUser.name}.</p>
            <div className="workspace-shortcuts">

            {menuItems.filter(item =>
              !["dashboard","about"].includes(item.id)
            ).map(item => (
              <button key={item.id}
                onClick={() => changeTab(item.id)}>
                {item.label}
              </button>
            ))}

            </div>
            {!menuItems.some(item =>
              !["dashboard","about"].includes(item.id)
            ) && <p>
              Your dedicated department page is not available yet.
            </p>}
          </section>
      )}

      {!isSuperAdmin && canViewOperations && canViewOrders &&
        ["dispatch","tracking"].includes(activeTab) && (
          <Dispatch store={stores[0]} orders={orders} tracking={activeTab==="tracking"}
            refresh={fetchOrders} onChangeTab={changeTab} loading={ordersLoading} error={ordersError}/>
      )}
      {activeTab === "dashboard" && !isSuperAdmin &&
        canViewOperationsDashboard && (
        <Operations permissions={permissions} orders={orders} stores={stores} partner={partner} franchise={franchise} refresh={fetchOrders} onChangeTab={changeTab} loading={ordersLoading} error={ordersError}/>
      )}

      {activeTab === "analytics" && isSuperAdmin && <AnalyticsPage orders={orders} loading={ordersLoading} error={ordersError}/>}
      {activeTab === "customers" && isSuperAdmin && <CustomerDirectory/>}
      {activeTab === "monitoring" && isSuperAdmin && <SystemHealth/>}
      {activeTab === "offers" && isSuperAdmin && <StoreCommerce/>}
      {activeTab === "subscriptions" && isSuperAdmin && <MasterRates subscriptionsOnly/>}
      {activeTab === "dashboard" && isSuperAdmin && (
        <Dashboard
          currentUser={currentUser}
          orders={orders}
          ordersLoading={ordersLoading}
          ordersError={ordersError}
          pendingOrders={pendingOrders}
          deliveredOrders={deliveredOrders}
          totalRevenue={totalRevenue}
          delivery={delivery}
          riders={riders}
          onRefreshOrders={refreshDashboard}
          onChangeTab={changeTab}
          todayOrders={todayOrders}
          todaySales={todaySales}
        />
      )}

      {/* =====================================
          PRODUCT INVENTORY
      ===================================== */}

      {!isSuperAdmin &&
        ["sales","accounts","packing"].includes(activeTab) &&
        canAccessTab(activeTab, permissions) && (
          <DepartmentDashboard
            key={stores?.[0]?._id + activeTab}
            department={activeTab}
            store={stores?.[0]}
            canManagePacking={
              hasPermission(permissions,"MANAGE_PACKING")
            }
            canManageAccounts={
              hasPermission(permissions,"MANAGE_ACCOUNTS")
            }
          />
        )}

      {activeTab === "finance" && isSuperAdmin && <FinanceCentre/>}

      {activeTab === "payments" && <Payments
    canManageAccounts={
      platformAdmin ||
      hasPermission(permissions, "MANAGE_ACCOUNTS")
    } owner={currentUser.role==="superadmin"} orders={orders} loading={ordersLoading} error={ordersError} gateway={gateway} refresh={fetchOrders}/>}
      {["inventory","add"].includes(activeTab) && (
        <ProductInventory
    canManageProducts={canAddProducts}
    canManageSubscriptions={
      platformAdmin || (
        hasPermission(permissions, "MANAGE_PRODUCTS") &&
        hasPermission(permissions, "MANAGE_INVENTORY")
      )
    }
    selected={catalogStore} select={setCatalogStore} stores={stores} startAdd={activeTab==="add"} service={service} onChangeTab={changeTab}/>
      )}

      {/* =====================================
          CUSTOMER ORDERS
      ===================================== */}

      {activeTab === "orders" && (
        <CustomerOrders
          orders={orders}
          ordersLoading={ordersLoading}
          ordersError={ordersError}
          fetchOrders={fetchOrders}
          riders={stores ? riders.filter(r=>stores.some(s=>s._id===r.branchId)) : riders}
          canAssignRider={canManageDelivery}
              canManageOrders={canManageOrders}
          ridersLoading={ridersLoading}
          assigningOrder={assigningOrder}
          assignRider={assignRider}
          updateOrderStatus={updateOrderStatus}
        />
      )}

      {/* =====================================
          DELIVERY SETTINGS
      ===================================== */}

      {activeTab === "delivery" && (
        <>
        <DeliverySettings
          disabled={!delivery || settingsBusy}
          deliverySettings={deliverySettings}
          handleDeliveryChange={handleDeliveryChange}
          saveDeliverySettings={saveDeliverySettings}
          settingsMessage={settingsBusy?"Saving...":settingsMessage}
        />
        </>
      )}

      {/* =====================================
          CATEGORY MANAGEMENT
      ===================================== */}

      {activeTab === "kitchen" &&
        canAccessTab("kitchen", permissions, platformAdmin) && (
          <KitchenManagement
            stores={stores}
            platformAdmin={platformAdmin}
            onLogout={logoutAdmin}
          />
      )}

      {activeTab === "cities" && isSuperAdmin && (
        <CityManagement onLogout={logoutAdmin}/>
      )}

      {activeTab === "organization" && isSuperAdmin && (
        <OrganizationManagement onLogout={logoutAdmin} />
      )}

      {activeTab === "store-admins" && isSuperAdmin && (
        <StoreManagementCentre onLogout={logoutAdmin} />
      )}

      {activeTab === "riders" && (
          <RiderManagement
            canRegister={canManageDelivery}
            allowedStores={stores} onChanged={fetchRiders}
          />
        )}

      {activeTab==="push" && !partner && !franchise && canAccessTab("push",permissions,isSuperAdmin) && <PushCentre owner={isSuperAdmin} stores={stores}/>}
      {activeTab === "support" && canAccessTab("support",permissions,isSuperAdmin) && <SupportInbox owner={isSuperAdmin} branch={isSuperAdmin?"":stores[0]?._id}/>}
      {(activeTab?.startsWith("vendor") || activeTab==="settlements") && (isSuperAdmin || (activeTab==="vendors" && canAccessTab("vendors",permissions)) || (partner && activeTab==="settlements" && canAccessTab("settlements",permissions))) &&
        <VendorDesk key={activeTab+(stores?.[0]?._id||"")} section={activeTab} permissions={permissions} partner={partner} franchise={franchise} manage={activeTab.startsWith("vendor")} owner={isSuperAdmin} branchId={stores?.[0]?._id} navigateTab={changeTab}/>}
      {activeTab === "incentives" && isSuperAdmin && <RiderRates/>}
      {activeTab === "branding" && isSuperAdmin && <BrandManagement />}

      {/* V147_WEBSITE_MANAGEMENT */}

      {activeTab === "website-management" &&
        isSuperAdmin &&
        platformAdmin &&
        canAccessTab(
          "website-management",
          permissions,
          platformAdmin
        ) && (
          <WebsiteManagement />
        )}
      {activeTab === "security" && isSuperAdmin && <SecurityCentre onLogout={logoutAdmin} />}
      {isSuperAdmin && ["master","approvals"].includes(activeTab) &&
        <ProductInventory key={activeTab} master initialFilter={activeTab==="approvals"?"PENDING":""} canManageProducts/>}
      {isSuperAdmin && ["menus","variants","migration","stockReport"].includes(activeTab) &&
        <CatalogReport key={activeTab} view={activeTab}/>}
      {activeTab === "product-images" && isSuperAdmin && (
        <ProductImageLibrary />
      )}

      {activeTab === "categories" && (
        <CategoryManagement />
      )}

      {/* =====================================
          ABOUT ORGANIGO
      ===================================== */}

      {activeTab === "about" && (
        <AboutOrganigo owner={isSuperAdmin} />
      )}

    </AdminLayout>
  );
}

export default Admin;
