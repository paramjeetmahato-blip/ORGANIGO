import {
  cartPayload,
  cartIdentity
} from "../utils/cartIdentity.mjs";
import ShopIcon from "../components/ShopIcon";
import { prepPhoto } from "../utils/prepPhotos.mjs";
import { packLabel } from "../utils/packLabel.mjs";
import MapAccess from "../components/MapAccess";
import {useBrand} from "../branding/brand";
import { formatCartPrice as formatPrice } from "../utils/formatters.mjs";
import {readLocation as getCustomerLocation,writeLocation} from "../utils/customerLocation";
import { optimizedImage, retryOriginal } from "../utils/optimizedImage.mjs";
import { coverage } from "../utils/deliveryZones";
import { useEffect, useState, useRef } from "react";
import { useNavigate } from "react-router-dom";
import { getToken, getUser } from "../utils/auth";
import API_BASE_URL from "../services/api";
import { useCart } from "../context/CartContext";
import "../styles/customer/Cart.css";
import "../styles/customer/Cart.mobile.css";
import "../styles/customer/Cart.desktop.css";
import "../styles/customer/Checkout.mobile.css";
import "../styles/customer/Checkout.desktop.css";
import "../styles/customer/CartFinalV145.css";

const DEFAULT_HUB = {
  latitude: 22.5504,
  longitude: 85.8025,
  radius: 10,
  active: true,
};

const ADDRESS_API = `${API_BASE_URL}/api/addresses`;
const ORDER_API = `${API_BASE_URL}/api/orders`;

function getDeliverySettings() {
  try {
    const saved = localStorage.getItem("organigoDeliverySettings");

    return saved
      ? { ...DEFAULT_HUB, ...JSON.parse(saved) }
      : DEFAULT_HUB;
  } catch {
    return DEFAULT_HUB;
  }
}

function checkDeliveryAvailability(address = null) {
  const location = address
    ? getAddressLocation(address)
    : getCustomerLocation();

  const settings = getDeliverySettings();

  if (!location) {
    return {
      available: false,
      message: "Please select a delivery address with location.",
    };
  }

  if (!settings.active) {
    return {
      available: false,
      message: "Delivery is currently unavailable.",
    };
  }

  const customerLat = Number(location.latitude);
  const customerLon = Number(location.longitude);
  const hubLat = Number(settings.latitude);
  const hubLon = Number(settings.longitude);
  const radius = Number(settings.radius);

  const coordinates = [
    customerLat,
    customerLon,
    hubLat,
    hubLon,
    radius,
  ];

  if (
    !coordinates.every(Number.isFinite) ||
    radius <= 0 ||
    Math.abs(customerLat) > 90 ||
    Math.abs(customerLon) > 180 ||
    Math.abs(hubLat) > 90 ||
    Math.abs(hubLon) > 180
  ) {
    return {
      available: false,
      message: "Invalid delivery location. Please select again.",
    };
  }

  const {distance,available}=coverage(settings,customerLat,customerLon);
  if (available) {
    return {
      available: true,
      distance: distance.toFixed(2),
      message: "Delivery is available at your location.",
    };
  }

  return {
    available: false,
    distance: distance.toFixed(2),
    message: `Your location is ${distance.toFixed(2)} km away. Outside the current delivery zones.`,
  };
}


function getAddressLocation(address) {
  if (
    !address ||
    address.latitude == null ||
    address.longitude == null
  ) {
    return null;
  }

  const latitude = Number(address.latitude);
  const longitude = Number(address.longitude);

  if (
    !Number.isFinite(latitude) ||
    !Number.isFinite(longitude) ||
    Math.abs(latitude) > 90 ||
    Math.abs(longitude) > 180
  ) {
    return null;
  }

  return {
    latitude,
    longitude,
    name: address.label || "Saved Address",
    fullAddress: getFullAddress(address),
    source: "saved-address",
  };
}

function getFullAddress(address) {
  if (!address) return "";

  return [
    address.houseNo,
    address.floor,
    address.area,
    address.landmark,
    address.city,
    address.state,
    address.pincode,
  ]
    .filter(Boolean)
    .join(", ");
}

function Cart({ drawer = false }) {
  const brand = useBrand();
  const navigate = useNavigate();

  const {
    cartItems,
    increaseQuantity,
    decreaseQuantity,
    removeFromCart,
    sync, afterOrder, refreshCart,
    cartTotal,
  } = useCart();

  /* =========================================
     CHECKOUT STAGES
  ========================================= */

  const [checkoutStep, setCheckoutStep] = useState(()=>sessionStorage.getItem("organigoCheckoutReturnStep")==="address"?"address":"cart");

  const [sandbox,setSandbox] = useState(false);
  useEffect(()=>{
    if (checkoutStep==="payment") fetch(ORDER_API+"/payment-options")
      .then(r=>r.json()).then(d=>setSandbox(d.sandbox===true)).catch(()=>setSandbox(false));
  },[checkoutStep]);
  const [selectedPaymentMethod, setSelectedPaymentMethod] =
    useState("cod");


  /* =========================================
     CART STATES
  ========================================= */

  const [checkoutMessage, setCheckoutMessage] = useState("");

  const [savedExtras]=useState(()=>{
    try{return JSON.parse(sessionStorage.getItem("organigoCartExtras"))||{};}catch{return {};}
  });
  const [donationSelected, setDonationSelected] = useState(savedExtras.donation===1);

  const [selectedTip, setSelectedTip] = useState([20,30,50].includes(savedExtras.deliveryTip)?savedExtras.deliveryTip:0);

  const [customTip, setCustomTip] = useState(savedExtras.customTip||"");

  const [showCustomTip, setShowCustomTip] = useState(Boolean(savedExtras.customTip));

  /* =========================================
     ADDRESS STATES
  ========================================= */

  const [savedAddresses, setSavedAddresses] = useState([]);

  const [selectedAddress, setSelectedAddress] = useState(null);

  const [addressLoading, setAddressLoading] = useState(true);

  const [addressError, setAddressError] = useState("");

  const [addressSelecting, setAddressSelecting] = useState(false);

  // V146_SAFE_BILLING
  const [addressUnconfirmed,setAddressUnconfirmed]=useState(false);
  const [preview,setPreview]=useState(null);

  /* =========================================
     ORDER STATES
  ========================================= */

  const [paymentLoading, setPaymentLoading] = useState(false);

  // V146_PERSISTENT_CHECKOUT
  const submissionLock=useRef(false);

  // V1482_CHECKOUT_LOCATION_SAFETY
  const addressEpoch=useRef(0);

  // V146_CHECKOUT_RECOVERY_UI
  const [recoveryLoading,setRecoveryLoading]=useState(false);
  const [recoveryMessage,setRecoveryMessage]=useState("");

  const recoveryUser=getUser();

  const recoveryCustomerId=recoveryUser?._id ||
    recoveryUser?.id ||
    recoveryUser?.userId ||
    recoveryUser?.phone;

  const recoveryKey=recoveryUser?.role==="customer" &&
    recoveryCustomerId
    ? "organigoPendingCheckout:"+API_BASE_URL+":"+recoveryCustomerId
    : null;

  let pendingCheckout=null;

  try{
    if(recoveryKey){
      pendingCheckout=JSON.parse(
        sessionStorage.getItem(recoveryKey)||"null"
      );
    }
  }catch{
    pendingCheckout=null;
  }

  const [delivery, setDelivery] = useState(
    checkDeliveryAvailability
  );

  /* =========================================
     RETURN FROM ADD ADDRESS PAGE
  ========================================= */

  useEffect(() => {
    const returnStep = sessionStorage.getItem(
      "organigoCheckoutReturnStep"
    );

    if (returnStep === "address") {
      sessionStorage.removeItem("organigoCheckoutReturnStep");

    }
  }, []);

  /* =========================================
     DELIVERY LOCATION REFRESH
  ========================================= */

  useEffect(() => {
    const updateDelivery = () => {
      setDelivery(
        checkDeliveryAvailability(selectedAddress)
      );
    };

    updateDelivery();

    window.addEventListener("organigoDeliverySettingsUpdated",updateDelivery);
    window.addEventListener("focus", updateDelivery);
    window.addEventListener("storage", updateDelivery);

    window.addEventListener(
      "organigoLocationUpdated",
      updateDelivery
    );

    window.addEventListener(
      "organigoSelectedAddressUpdated",
      updateDelivery
    );

    return () => {
      window.removeEventListener("organigoDeliverySettingsUpdated",updateDelivery);
      window.removeEventListener("focus", updateDelivery);
      window.removeEventListener("storage", updateDelivery);

      window.removeEventListener(
        "organigoLocationUpdated",
        updateDelivery
      );

      window.removeEventListener(
        "organigoSelectedAddressUpdated",
        updateDelivery
      );
    };
  }, [selectedAddress]);

  /* =========================================
     LOAD SAVED ADDRESSES
  ========================================= */

  useEffect(() => {
    // V1482_CHECKOUT_ADDRESS_SYNC
    let isMounted = true;
    let requestVersion = 0;
    let controller = null;

    const loadSavedAddresses = async () => {
      const version = ++requestVersion;
      addressEpoch.current++;
      setAddressLoading(true);
      setAddressUnconfirmed(true);
      setPreview(null);
      controller?.abort();
      controller = new AbortController();
      const token = getToken();

      if (!token) {
        if (isMounted) {
          setSavedAddresses([]);
          setSelectedAddress(null);
          setAddressLoading(false);
        }
        return;
      }

      try {
        const response = await fetch(ADDRESS_API, {
          cache: "no-store",
          signal: AbortSignal.any([
            controller.signal,
            AbortSignal.timeout(15000)
          ]),
          headers: {
            Authorization: `Bearer ${token}`,
          },
        });

        const data = await response.json();

        if (!response.ok) {
          throw new Error(
            data.message || "Addresses load nahi hue."
          );
        }

        const addresses = data.addresses || [];

        const selected =
          addresses.find(
            (address) =>
              address._id === String(data.selectedAddressId)
          ) ||
          addresses.find((address) => address.isDefault) ||
          addresses[0] ||
          null;

        if (isMounted &&
            version === requestVersion &&
            token === getToken()) {
          setSavedAddresses(addresses);
          setSelectedAddress(selected);
          setAddressUnconfirmed(!selected);
          setAddressError("");
        }
      } catch (error) {
        if (error.name === "AbortError") return;

        console.error("Address Loading Error:", error);

        if (isMounted &&
            version === requestVersion &&
            token === getToken()) {
          setAddressError(error.message);
        }
      } finally {
        if (isMounted && version === requestVersion) {
          setAddressLoading(false);
        }
      }
    };

    loadSavedAddresses();

    const syncAddresses = () => {
      setCheckoutStep(step=>step==="payment"?"address":step);
      loadSavedAddresses();
    };

    window.addEventListener(
      "organigoSavedAddressChanged", syncAddresses
    );

    window.addEventListener(
      "organigoSelectedAddressUpdated", syncAddresses
    );

    return () => {
      isMounted = false;
      controller?.abort();

      window.removeEventListener(
        "organigoSavedAddressChanged", syncAddresses
      );

      window.removeEventListener(
        "organigoSelectedAddressUpdated", syncAddresses
      );
    };
  }, []);

  /* =========================================
     CART CALCULATIONS
  ========================================= */

  const itemCount = cartItems.reduce(
    (total, item) =>
      total + Number(item.quantity || 0),
    0
  );

  const subtotal = Number(cartTotal || 0);

  const donationAmount = donationSelected ? 1 : 0;

  const validCustomTip =
    customTip.trim() === "" ? 0 : Number(customTip);

  const tipAmount = showCustomTip
    ? validCustomTip
    : selectedTip;

  const [coupon,setCoupon]=useState(savedExtras.coupon||"");
  const [checkNumber,recheck]=useState(0);
  const extras={tip:Math.round(tipAmount*100),donation:donationAmount*100,coupon};
  const quoteBody=!addressLoading && !addressSelecting && !addressUnconfirmed && selectedAddress && cartItems.length && sync.scope && !sync.busy && !sync.error
    ? JSON.stringify({checkNumber,location:getAddressLocation(selectedAddress),extras,scope:sync.scope,version:sync.version})
    : "";
  useEffect(()=>{
    if(!quoteBody) return;
    const controller=new AbortController();
    const timer=setTimeout(async()=>{
      try{
        const response=await fetch(API_BASE_URL+"/api/commerce/quote",{method:"POST",
          headers:{Authorization:"Bearer "+getToken(),"Content-Type":"application/json"},
          body:quoteBody,signal:AbortSignal.any([
            controller.signal,
            AbortSignal.timeout(15000)
          ])});
        const result=await response.json();
        if(!response.ok) throw new Error(result.message);
        if(!controller.signal.aborted) setPreview({key:quoteBody,...result});
      } catch(error){
        if(!controller.signal.aborted) setPreview({key:quoteBody,error:error.message});
      }
    },50);
    return ()=>{clearTimeout(timer);controller.abort();};
  },[quoteBody]);
  const quote=quoteBody && preview?.key===quoteBody ? preview : null;
  const charges=quote?.charges;
  const split=quote?.groups?.length>1;
  const deliveryGroups=split && <section className="cart-deliveries" aria-label="Deliveries by store">
    <strong>{quote.groups.length} deliveries · Pay each rider separately</strong>
    <p>Delivery fees apply per store. Any tip is split across deliveries.</p>
    {quote.groups.map((group,index)=><article key={group.store.code}>
      <div><strong>{index+1}. {group.store.name}</strong><b>{formatPrice(group.charges.total/100)}</b></div>
      <small>{group.distance.toFixed(1)} km · Delivery {formatPrice(group.charges.delivery/100)}</small>
      {group.rows.map(row=><div key={row.id}><span>{row.quantity} × {row.name}</span><span>{formatPrice(row.quantity*row.price)}</span></div>)}
    </article>)}
  </section>;
  const payableTotal=charges ? charges.total/100 : subtotal;
  const billRows=<>
    {charges ? Object.entries({delivery:"Delivery",packing:"Packing",handling:"Handling",platform:"Platform fee",
      discount:quote.groups?.[0]?.charges?.firstApplied?"First order savings":"Coupon savings",gst:"GST on service charges",tip:"Delivery tip",donation:"Donation"}).map(([key,label])=>
        (charges[key]>0 || key==="delivery") && <div key={key} className="cart-bill-row">
          <span>{label}</span><strong>{key==="discount"?"−":""}{charges[key]?formatPrice(charges[key]/100):"Free"}</strong>
        </div>) :
      <p className="cart-bill-note" role="status">{quote?.error || (addressUnconfirmed
        ? "Please confirm your delivery address again."
        : selectedAddress
          ? "Calculating your latest bill…"
          : "Choose a delivery address to see final charges.")}</p>}
    {quote?.error && <button className="cart-share-button" onClick={()=>{recheck(n=>n+1);refreshCart();}}>Refresh cart</button>}
  </>;

  /* =========================================
     SHARE CART
  ========================================= */

  const handleShare = async () => {
    const shareData = {
      title: brand.name+" Cart",
      text: `My ${brand.name} cart has ${itemCount} items worth ${formatPrice(subtotal)}.`,
      url: window.location.href,
    };

    try {
      if (navigator.share) {
        await navigator.share(shareData);
      } else if (navigator.clipboard?.writeText) {
        await navigator.clipboard.writeText(shareData.text);
        window.alert("Cart details copied!");
      } else {
        window.alert(shareData.text);
      }
    } catch (error) {
      if (error.name !== "AbortError") {
        console.error(error);
      }
    }
  };

  /* =========================================
     TIP SELECTION
  ========================================= */

  const handleTipSelect = (amount) => {
    setShowCustomTip(false);
    setCustomTip("");

    setSelectedTip((current) =>
      current === amount ? 0 : amount
    );
  };

  /* =========================================
     SAVE CART EXTRAS
  ========================================= */

  const saveCartExtras = () => {
    sessionStorage.setItem(
      "organigoCartExtras",
      JSON.stringify({
        donation: donationAmount,
        deliveryTip: tipAmount, coupon, customTip:showCustomTip?customTip:"",
      })
    );
  };

  /* =========================================
     CART -> ADDRESS
  ========================================= */

  const handleCheckout = () => {
    if (cartItems.length === 0) {
      setCheckoutMessage("Your cart is empty.");
      return;
    }

    if (
      showCustomTip &&
      (
        !Number.isFinite(validCustomTip) ||
        validCustomTip < 0
      )
    ) {
      setCheckoutMessage("Please enter a valid tip amount.");
      return;
    }

    setCheckoutMessage("");

    saveCartExtras();

    const token = getToken();

    if (!token) {
      navigate("/login", {
        state: {
          from: "/cart",
        },
      });

      return;
    }

    setCheckoutStep("address");
  };

  /* =========================================
     SELECT SAVED ADDRESS
  ========================================= */

  const handleSelectAddress = async (addressId) => {
    const address = savedAddresses.find(
      (item) => item._id === addressId
    );

    if (!address || addressLoading || addressSelecting ||
        paymentLoading || submissionLock.current) return;

    const token = getToken();

    if (!token) {
      navigate("/login", {
        state: { from: "/cart" },
      });

      return;
    }

    // V146_FAST_CHECKOUT
    const previousAddress = selectedAddress;
    addressEpoch.current++;

    setAddressSelecting(true);
    setAddressUnconfirmed(true);
    setPreview(null);
    setAddressError("");
    setSelectedAddress(address);
    setDelivery(checkDeliveryAvailability(address));

    try {

      const response = await fetch(
        `${ADDRESS_API}/${addressId}/select`,
        {
          method: "PATCH",
          signal: AbortSignal.timeout(15000),
          headers: {
            Authorization: `Bearer ${token}`,
          },
        }
      );

      const data = await response.json();

      if (!response.ok) {
        throw new Error(
          data.message || "Address select nahi hua."
        );
      }

      const confirmedAddress=data.selectedAddress;

      if(
        !data.success ||
        !confirmedAddress ||
        String(confirmedAddress._id)!==String(addressId)
      ){
        throw new Error("Address confirmation failed.");
      }

      if(getToken()!==token){
        throw new Error("Customer session changed.");
      }

      setSelectedAddress(confirmedAddress);

      const addressLocation =
        getAddressLocation(confirmedAddress);

      writeLocation(addressLocation && {...addressLocation,addressId:address._id});

      window.dispatchEvent(
        new Event("organigoLocationUpdated")
      );

      window.dispatchEvent(
        new Event("organigoSelectedAddressUpdated")
      );

      const latestDelivery =
        checkDeliveryAvailability(confirmedAddress);

      setDelivery(latestDelivery);
      setAddressUnconfirmed(false);
      recheck(n=>n+1);
    } catch (error) {
      console.error("Address Selection Error:", error);
      setSelectedAddress(previousAddress);
      setDelivery(checkDeliveryAvailability(previousAddress));
      setAddressUnconfirmed(true);
      setPreview(null);
      setAddressError(
        "Address could not be confirmed. Please try again."
      );
    } finally {
      setAddressSelecting(false);
    }
  };

  /* =========================================
     ADDRESS -> PAYMENT
  ========================================= */

  const handleProceedToPayment = () => {
    if (addressLoading) return;
    if (
      addressSelecting ||
      addressUnconfirmed ||
      sync.busy ||
      sync.error
    ) return;
    if (!selectedAddress) {
      setAddressError("Please select a delivery address.");
      return;
    }

    const latestDelivery =
      checkDeliveryAvailability(selectedAddress);

    setDelivery(latestDelivery);

    if (!charges) {
      setAddressError(quote?.error || sync.error || "Please wait for the updated bill.");
      return;
    }

    setAddressError("");
    if (split) setSelectedPaymentMethod("cod");
    setCheckoutStep("payment");
  };

  /* =========================================
     ADD NEW ADDRESS
  ========================================= */

  const handleAddNewAddress = () => {
    saveCartExtras();
    sessionStorage.setItem(
      "organigoCheckoutReturnStep",
      "address"
    );


    navigate("/addresses", {
      state: {
        returnToCart: true,
      },
    });
  };

  /* =========================================
     PLACE ORDER
  ========================================= */

  // V146_CHECKOUT_SAFETY_GUARD
  const verifyCheckoutBackend=async(token)=>{
    const response=await fetch(
      ORDER_API+"/checkout-capabilities",
      {
        headers:{
          Authorization:"Bearer "+token
        },
        cache:"no-store",
        signal:AbortSignal.timeout(10000)
      }
    );

    if(!response.ok){
      throw new Error(
        "Secure checkout is temporarily unavailable."
      );
    }

    const data=await response.json();

    if(
      data.success!==true ||
      data.protocolVersion!==1 ||
      data.idempotency!==true ||
      data.recovery!==true ||
      data.registry!==true ||
      data.safeRetry!==true
    ){
      throw new Error(
        "Secure checkout is temporarily unavailable."
      );
    }

    if(getToken()!==token){
      throw new Error("Customer session changed.");
    }
  };

  const recoverCheckout=async()=>{
    if(!pendingCheckout?.requestId ||
       submissionLock.current) return;

    const token=getToken();
    if(!token) return;

    submissionLock.current=true;
    setRecoveryLoading(true);
    setPaymentLoading(true);
    setRecoveryMessage("");

    try{
      const response=await fetch(
        ORDER_API+"/checkout-status/"+
        encodeURIComponent(pendingCheckout.requestId),
        {
          headers:{
            Authorization:"Bearer "+token
          },
          cache:"no-store",
          signal:AbortSignal.timeout(15000)
        }
      );

      const data=await response.json();

      if(getToken()!==token) return;

      if(!response.ok || !data.success){
        throw new Error(
          data.message || "Unable to check order status."
        );
      }

      if(!data.found){
        setRecoveryMessage(
          "Order is not confirmed yet. Please check again shortly."
        );
        return;
      }

      const current=JSON.parse(
        sessionStorage.getItem(recoveryKey)||"null"
      );

      if(current?.requestId===pendingCheckout.requestId){
        sessionStorage.removeItem(recoveryKey);
      }

      refreshCart();

      navigate("/my-orders",{
        replace:true,
        state:{
          orderPlaced:true,
          order:data.order
        }
      });

    }catch(error){
      setRecoveryMessage(
        error.message || "Unable to confirm your order."
      );
    }finally{
      submissionLock.current=false;
      setRecoveryLoading(false);
      setPaymentLoading(false);
    }
  };

  // V146_EXPLICIT_SAFE_RETRY

  const retryPendingCheckout=async()=>{
    if(!recoveryKey || submissionLock.current) return;

    const token=getToken();
    if(!token) return;

    if(!window.confirm(
      "Retry your previous order using the original checkout details?"
    )) return;

    submissionLock.current=true;
    setRecoveryLoading(true);
    setPaymentLoading(true);
    setRecoveryMessage("");

    try{
      const pending=JSON.parse(
        sessionStorage.getItem(recoveryKey)||"null"
      );

      if(!pending?.requestId || !pending?.payload ||
         pending.requestId!==pendingCheckout?.requestId){
        throw new Error("Previous checkout is unavailable.");
      }

      if(pending.registryProtocol!==1){
        throw new Error(
          "Previous checkout requires manual order verification."
        );
      }

      const payload=JSON.parse(pending.payload);

      await verifyCheckoutBackend(token);

      const response=await fetch(ORDER_API,{
        method:"POST",
        headers:{
          Authorization:"Bearer "+token,
          "Content-Type":"application/json"
        },
        body:JSON.stringify({
          ...payload,
          checkoutRequestId:pending.requestId
        }),
        cache:"no-store",
        signal:AbortSignal.timeout(30000)
      });

      const data=await response.json();

      if(getToken()!==token) return;

      if(!response.ok || !data.success ||
         !data.order?.orderId){
        throw new Error(
          data.message || "Order confirmation is still pending."
        );
      }

      const current=JSON.parse(
        sessionStorage.getItem(recoveryKey)||"null"
      );

      if(current?.requestId!==pending.requestId){
        throw new Error("Checkout state changed. Check My Orders.");
      }

      sessionStorage.removeItem(recoveryKey);

      refreshCart();

      navigate("/my-orders",{
        replace:true,
        state:{
          orderPlaced:true,
          order:data.order
        }
      });

    }catch(error){
      setRecoveryMessage(
        error.message || "Unable to confirm your previous order."
      );
    }finally{
      submissionLock.current=false;
      setRecoveryLoading(false);
      setPaymentLoading(false);
    }
  };

  // V146_CLOSE_PENDING_CHECKOUT

  const closePendingCheckout=async()=>{
    if(!recoveryKey || submissionLock.current) return;

    const token=getToken();
    if(!token) return;

    if(!window.confirm(
      "Close this pending checkout? Already placed orders will not be cancelled."
    )) return;

    submissionLock.current=true;
    setRecoveryLoading(true);
    setPaymentLoading(true);
    setRecoveryMessage("");

    try{
      const pending=JSON.parse(
        sessionStorage.getItem(recoveryKey)||"null"
      );

      if(
        !pending?.requestId ||
        pending.registryProtocol!==1 ||
        pending.requestId!==pendingCheckout?.requestId
      ){
        throw new Error(
          "Previous checkout requires manual verification."
        );
      }

      await verifyCheckoutBackend(token);

      const response=await fetch(
        ORDER_API+"/checkout-close/"+
        encodeURIComponent(pending.requestId),
        {
          method:"POST",
          headers:{
            Authorization:"Bearer "+token
          },
          cache:"no-store",
          signal:AbortSignal.timeout(30000)
        }
      );

      const data=await response.json();

      if(getToken()!==token) return;

      if(!response.ok || !data.success){
        throw new Error(
          data.message || "Checkout remains unresolved."
        );
      }

      const completed=
        data.found===true &&
        data.status==="COMPLETED" &&
        Boolean(data.order?.orderId);

      const closed=
        data.closed===true &&
        data.found===false &&
        ["CANCELLED","REJECTED"].includes(data.status);

      if(!completed && !closed){
        throw new Error("Checkout remains unresolved.");
      }

      const current=JSON.parse(
        sessionStorage.getItem(recoveryKey)||"null"
      );

      if(current?.requestId!==pending.requestId){
        throw new Error("Checkout state changed.");
      }

      sessionStorage.removeItem(recoveryKey);

      if(completed){
        sessionStorage.removeItem("organigoCartExtras");
        sessionStorage.removeItem(
          "organigoCheckoutReturnStep"
        );

        afterOrder();

        navigate("/my-orders",{
          replace:true,
          state:{
            orderPlaced:true,
            order:data.order
          }
        });

        return;
      }

      setCheckoutStep("cart");
      setCheckoutMessage(
        "Previous checkout closed. Review your cart before ordering again."
      );

      recheck(n=>n+1);
      refreshCart();

    }catch(error){
      if(getToken()===token){
        setRecoveryMessage(
          error.message || "Unable to close checkout safely."
        );
      }
    }finally{
      submissionLock.current=false;
      setRecoveryLoading(false);
      setPaymentLoading(false);
    }
  };

  const recoveryPanel=pendingCheckout?.requestId ? (
    <section className="v146-recovery-panel" aria-live="polite">
      <strong>Order confirmation pending</strong>

      <p>
        Please check your previous order before placing another order.
      </p>

      <button
        type="button"
        className="cart-primary-button"
        onClick={recoverCheckout}
        disabled={paymentLoading || recoveryLoading}
      >
        {recoveryLoading
          ? "Checking order..."
          : "Check order status"}
      </button>

      <button
        type="button"
        className="v146-recovery-link"
        disabled={paymentLoading}
        onClick={()=>navigate("/my-orders")}
      >
        View My Orders
      </button>

      <button
        type="button"
        className="v146-recovery-link"
        disabled={
          paymentLoading ||
          recoveryLoading ||
          pendingCheckout.registryProtocol!==1
        }
        onClick={retryPendingCheckout}
      >
        Retry Previous Order
      </button>

      {pendingCheckout.registryProtocol===1 ? (
        <button
          type="button"
          className="v146-recovery-link"
          disabled={paymentLoading || recoveryLoading}
          onClick={closePendingCheckout}
        >
          Close Pending Checkout
        </button>
      ):(
        <p role="status">
          Previous checkout requires manual order verification.
        </p>
      )}

      {recoveryMessage && <p role="status">{recoveryMessage}</p>}
    </section>
  ):null;

  const handlePlaceOrder = async () => {
    if (addressLoading) return;

    const checkoutAddressEpoch=addressEpoch.current;

    if (
      submissionLock.current ||
      paymentLoading ||
      addressSelecting ||
      addressUnconfirmed ||
      sync.busy ||
      sync.error ||
      !charges ||
      !Number.isFinite(tipAmount)
    ) return;

    const online = selectedPaymentMethod==="sandbox" && sandbox && !split;
    if (!online && selectedPaymentMethod !== "cod") {
      setCheckoutMessage(
        "This payment method is coming soon. Please select Cash on Delivery."
      );
      return;
    }

    if (!selectedAddress) {
      setCheckoutStep("address");
      setCheckoutMessage("Please select a delivery address.");
      return;
    }

    const latestDelivery =
      checkDeliveryAvailability(selectedAddress);

    setDelivery(latestDelivery);


    const token = getToken();

    if (!token) {
      navigate("/login", {
        state: { from: "/cart" },
      });
      return;
    }

    const addressLocation =
      getAddressLocation(selectedAddress);

    if (!addressLocation) {
      setCheckoutStep("address");
      setCheckoutMessage(
        "Selected address does not have valid map coordinates."
      );
      return;
    }

    const customerPhone = getUser()?.phone || selectedAddress.phone;

    if (!customerPhone) {
      setCheckoutStep("address");
      setCheckoutMessage(
        "Selected address does not have a phone number."
      );
      return;
    }

    const orderItems = cartItems.map((item) => ({
      productId: cartPayload(item).productId,
      storeId: cartPayload(item).storeId,
      quantity: Number(item.quantity),
    }));

    if (
      orderItems.some(
        (item) =>
          !item.productId ||
          !Number.isInteger(item.quantity) ||
          item.quantity < 1
      )
    ) {
      setCheckoutMessage(
        "Some cart items have invalid product details. Please refresh your cart."
      );
      return;
    }

    const orderPayload = {
      customer: {
        phone: customerPhone,
        address: getFullAddress(selectedAddress),
        city: selectedAddress.city,
        state: selectedAddress.state,
        pincode: selectedAddress.pincode,
      },

      location: {
        latitude: addressLocation.latitude,
        longitude: addressLocation.longitude,
      },

      planId:quote.planId, items: orderItems, extras, scope:sync.scope, version:sync.version,

      selectedAddressId: selectedAddress._id,

      deliveryAddressType: "saved",

      paymentMethod: online ? "Cashfree Sandbox" : "Cash on Delivery",
      expectedTotal: Number(payableTotal.toFixed(2)),
    };

    const user=getUser();
    const customerId=user?._id || user?.id || user?.userId || user?.phone;

    if(!customerId || user?.role!=="customer"){
      setCheckoutMessage("Please sign in again.");
      return;
    }

    const pendingKey="organigoPendingCheckout:"
      +API_BASE_URL+":"+customerId;

    submissionLock.current=true;

    try {
      setPaymentLoading(true);
      setCheckoutMessage("");

      await verifyCheckoutBackend(token);

      if(addressEpoch.current!==checkoutAddressEpoch){
        setCheckoutStep("address");
        throw new Error(
          "Delivery address changed. Please confirm your updated bill."
        );
      }

      const serialized=JSON.stringify(orderPayload);
      const stored=sessionStorage.getItem(pendingKey);
      let pending=stored?JSON.parse(stored):null;

      if(pending){
        if(pending.registryProtocol!==1){
          throw new Error(
            "Previous checkout requires manual order verification."
          );
        }

        throw new Error(
          "Resolve your previous checkout using the recovery panel."
        );
      }

      {
        pending={
          requestId:crypto.randomUUID(),
          payload:serialized,
          createdAt:Date.now(),
          registryProtocol:1
        };

        sessionStorage.setItem(
          pendingKey,JSON.stringify(pending)
        );
      }

      const response = await fetch(ORDER_API, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${token}`,
        },
        signal:AbortSignal.timeout(30000),
        body:JSON.stringify({
          ...JSON.parse(pending.payload),
          checkoutRequestId:pending.requestId
        }),
      });

      const data = await response.json();

      if (!response.ok || !data.success) {
        throw new Error(
          data.message || "Order place nahi ho paya."
        );
      }

      sessionStorage.removeItem(pendingKey);

      if(getToken()!==token) return;

      sessionStorage.removeItem("organigoCartExtras");
      sessionStorage.removeItem("organigoCheckoutReturnStep");

      afterOrder();


      navigate("/my-orders", {
        replace: true,
        state: {
          orderPlaced: true,
          order: data.order,
        },
      });
    } catch (error) {
      recheck(n=>n+1);
      refreshCart();

      setCheckoutMessage(
        error.message || "Something went wrong. Please try again."
      );
    } finally {
      submissionLock.current=false;
      setPaymentLoading(false);
    }
  };

  /* =========================================
     BACK BUTTON
  ========================================= */

  const handleStageBack = () => {
    // V145_ORDER_SUBMISSION_GUARD
    if (paymentLoading) return;
    setCheckoutMessage("");
    setAddressError("");

    if (checkoutStep === "payment") {
      setCheckoutStep("address");
      return;
    }

    if (checkoutStep === "address") {
      setCheckoutStep("cart");
      return;
    }

    navigate(-1);
  };

  /* =========================================
     EMPTY CART
  ========================================= */

  if (cartItems.length === 0) {
    return (
      <main className="cart-page">
        <div className="cart-shell cart-empty-shell">
          <header className="cart-topbar">
            <button
              type="button"
              className="cart-back-button"
              onClick={() => drawer ? navigate(-1) : navigate("/shop")}
            >
              <ShopIcon name="back"/>
            </button>

            <h1>My Cart</h1>
          </header>

          {recoveryPanel}
          <section className="cart-empty-state">
            <svg width="60" height="60" viewBox="0 0 32 32" fill="none" stroke="currentColor" strokeWidth="1.5" aria-hidden="true"><path d="M5 10h22l-2 18H7zM11 13V8a5 5 0 1 1 10 0v5"/></svg>

            <h1>{sync.busy?"Loading cart…":sync.error?"Cart unavailable":"Your cart is empty"}</h1>

            <p>
              Fresh fruits, vegetables and daily essentials
              are waiting for you.
            </p>

            <button
              type="button"
              className="cart-primary-button"
              onClick={() => drawer ? navigate(-1) : navigate("/shop")}
            >
              Continue Shopping
            </button>
          </section>
        </div>
      </main>
    );
  }

  /* =========================================
     MAIN UI
  ========================================= */

  return (
    <main className="cart-page">
      <div className="cart-shell">

        {/* HEADER */}

        <header className="cart-topbar">
          <button
            type="button"
            className="cart-back-button"
            onClick={handleStageBack}
            disabled={paymentLoading}
            aria-label="Go back"
          >
            <ShopIcon name="back"/>
          </button>

          <h1>
            {checkoutStep === "cart"
              ? "My Cart"
              : checkoutStep === "address"
              ? "Delivery Address"
              : "Payment"}
          </h1>

          {checkoutStep === "cart" && (
            <button
              type="button"
              className="cart-share-button"
              onClick={handleShare}
            >
              <span><ShopIcon name="share"/></span>
              Share
            </button>
          )}
        </header>
        {recoveryPanel}
        <ol className="basket-progress" aria-label="Checkout progress">
          {["cart","address","payment"].map((step,i)=>
            <li key={step} aria-current={checkoutStep===step?"step":undefined}>
              <span>{i+1}</span>{["Cart","Address","Payment"][i]}
            </li>)}
        </ol>

        {/* =====================================
            STAGE 1: CART
        ===================================== */}

        {checkoutStep === "cart" && (
          <div className="cart-layout">

            <section className="cart-main-column">

              <div className="cart-delivery-card">
                <img src={brand.logo} alt={brand.name} width="88"/>

                <div className="cart-delivery-copy">
                  <strong>{quote?.store?.name || "Your delivery"}</strong>

                  <span>
                    {itemCount}{" "}
                    {itemCount === 1 ? "item" : "items"}
                  </span>
                </div>

                <span className="cart-delivery-tag">
                  {charges ? quote.distance.toFixed(1)+" km" : brand.name}
                </span>
              </div>

              {deliveryGroups}
              {/* PRODUCTS */}

              <section className="cart-products-card">
                {cartItems.map((storedItem) => {
    const identity = cartIdentity(storedItem);
    const quotedItem = quote?.rows?.find(
      row => cartIdentity(row) === identity
    );

    const item = {
      ...storedItem,
      ...(quotedItem || {}),
      quantity: storedItem.quantity
    };

    return (
                  <article
                    className="cart-item"
                    key={identity}
                  >
                    <div className="cart-product-image">
                      {item.image ? (
                        <img
                          src={optimizedImage(prepPhoto(item,item), "thumbnail")}
                          onError={event=>retryOriginal(event,prepPhoto(item,item))}
                          decoding="async"
                          alt={item.name}
                        />
                      ) : (
                        <span><ShopIcon name="bag"/></span>
                      )}
                    </div>

                    <div className="cart-product-details">
                      <h2>{item.name}</h2>

                      {item.storeName && (
                        <div className="cart-seller-label">
                          {item.storeName}
                        </div>
                      )}

                      <p className="cart-product-weight" style={{whiteSpace:"normal",height:"auto"}}>
                        {item.available===false?"Insufficient stock":packLabel(item.unit,item.quantity) || item.weight || "Available"}
                      </p>

                      <strong className="cart-product-price">
                        {formatPrice(item.price)}
                        {item.bulkSavingPaise>0 && <small> · Bulk saving {formatPrice(item.bulkSavingPaise*item.quantity/100)}</small>}
                      </strong>

                      <span className="cart-item-line-total" hidden={item.quantity===1}>
                        Item total:{" "}
                        {formatPrice(
                          Number(item.price) *
                          Number(item.quantity)
                        )}
                      </span>

                      <button
                        type="button"
                        className="cart-remove-button"
                        onClick={() => removeFromCart(identity)}
                      >
                        Remove
                      </button>
                    </div>

                    <div className="cart-quantity-control">
                      <button
                        type="button"
                        onClick={() => decreaseQuantity(identity)}
                        aria-label="Decrease quantity"
                      >
                        −
                      </button>

                      <span>{item.quantity}</span>

                      <button
                        type="button"
                        disabled={item.stock!=null && item.quantity>=item.stock}
                        onClick={() => increaseQuantity(identity)}
                        aria-label="Increase quantity"
                      >
                        +
                      </button>
                    </div>
                  </article>
                );
                })}
              </section>

              </section>
            <section className="cart-side-column">
              {!split && quote?.groups?.[0]?.charges && <OfferSummary bill={quote.groups[0].charges} coupon={coupon}/>}
              <label className="cart-coupon">Have a coupon?
                <input maxLength={24} autoComplete="off" placeholder="Enter coupon code" value={coupon} onChange={e=>setCoupon(e.target.value.trim().toUpperCase())}/>
                <small>Eligible savings appear in your bill automatically.</small>
              </label>

              <section className="cart-bill-card">
                <h2>Bill details</h2>

                <div className="cart-bill-row">
                  <span>Items total</span>
                  <strong>{formatPrice(charges?charges.subtotal/100:subtotal)}</strong>
                </div>

                {billRows}
                <div className="cart-bill-divider" />

                <div className="cart-grand-total">
                  <strong>{charges?"Payable total":"Estimated subtotal"}</strong>
                  <strong>{formatPrice(payableTotal)}</strong>
                </div>

                <p className="cart-bill-note">
                  Final order amount is calculated by the server.
                </p>
              </section>

              {/* DONATION */}

              <section className="cart-donation-card">
                <div className="cart-donation-icon">
                  <ShopIcon name="heart"/>
                </div>

                <div className="cart-donation-copy">
                  <strong>Feed a Cow & Buffalo</strong>

                  <p>
                    Support animal feeding with fresh fodder
                    and nutritious food.
                  </p>
                </div>

                <strong className="cart-donation-amount">
                  ₹1
                </strong>

                <input
                  type="checkbox"
                  checked={donationSelected}
                  onChange={(event) =>
                    setDonationSelected(event.target.checked)
                  }
                  aria-label="Donate one rupee for animal feeding"
                />
              </section>

              {/* DELIVERY TIP */}

              <section className="cart-tip-card">
                <h2>Tip your delivery partner</h2>

                <p>
                  Your kindness means a lot to your delivery partner.
                </p>

                <div className="cart-tip-options">
                  {[20, 30, 50].map((amount) => (
                    <button
                      type="button"
                      key={amount}
                      className={
                        selectedTip === amount && !showCustomTip
                          ? "selected"
                          : ""
                      }
                      onClick={() => handleTipSelect(amount)}
                    >
                      ₹{amount}
                    </button>
                  ))}

                  <button
                    type="button"
                    className={showCustomTip ? "selected" : ""}
                    onClick={() => {
                      setShowCustomTip(true);
                      setSelectedTip(0);
                    }}
                  >
                    Custom
                  </button>
                </div>

                {showCustomTip && (
                  <label className="cart-custom-tip">
                    Enter tip amount (₹)

                    <input
                      type="number"
                      min="0"
                      step="1"
                      value={customTip}
                      onChange={(event) =>
                        setCustomTip(event.target.value)
                      }
                      placeholder="Enter amount"
                    />
                  </label>
                )}
              </section>

              <details className="cart-policy-card">
                <summary>Cancellation Policy</summary>

                <p>
                  Orders may not be cancellable once they
                  are packed for delivery. Refunds, where
                  applicable, follow {brand.name}&apos;s policy.
                </p>
              </details>

            </section>
          </div>
        )}

        {/* =====================================
            STAGE 2: ADDRESS
        ===================================== */}

        {checkoutStep === "address" && (
          <section className="cart-checkout-stage">

            <div className="cart-stage-heading">
              <h2>Select delivery address</h2>

              <p>
                Choose where you want your order delivered.
              </p>
            </div>

            {quote?.error && <p role="alert">{quote.error} <button onClick={()=>{recheck(n=>n+1);refreshCart();}}>Refresh cart</button></p>}
            {addressLoading ? (
              <div className="cart-address-loading">
                Loading your saved addresses...
              </div>
            ) : (
              <>
                {savedAddresses.length > 0 && (
                  <div className="cart-address-list">
                    {savedAddresses.map((address) => {
                      const isSelected =
                        selectedAddress?._id === address._id;

                      return (
                        <button
                          type="button"
                          key={address._id}
                          className={`cart-address-option ${
                            isSelected ? "selected" : ""
                          }`}
                          disabled={addressSelecting}
                          onClick={() =>
                            handleSelectAddress(address._id)
                          }
                        >
                          <span className="cart-address-radio">
                            {isSelected ? "✓" : ""}
                          </span>

                          <span className="cart-address-option-content">
                            <strong>
                              {address.label || "Address"}
                            </strong>

                            <span>
                              {getFullAddress(address)}
                            </span>

                            <small>
                              {address.fullName}
                              {address.phone
                                ? ` • ${address.phone}`
                                : ""}
                            </small>
                          </span>

                          {address.isDefault && (
                            <span className="cart-address-default">
                              DEFAULT
                            </span>
                          )}
                        </button>
                      );
                    })}
                  </div>
                )}

                <button
                  type="button"
                  className="cart-add-address-button"
                  onClick={handleAddNewAddress}
                >
                  + Add New Address
                </button>
              </>
            )}

            {selectedAddress && (
              <div className="cart-selected-address">
                <strong>
                  Selected: {selectedAddress.label || "Address"}
                </strong>

                <p>{getFullAddress(selectedAddress)}</p>
                <MapAccess point={selectedAddress}/>

                <span>
                  {selectedAddress.fullName}
                  {selectedAddress.phone
                    ? ` • ${selectedAddress.phone}`
                    : ""}
                </span>
              </div>
            )}

            <div
              className={`cart-delivery-status ${
                (charges || delivery.available)
                  ? "is-available"
                  : "is-unavailable"
              }`}
            >
              <strong>
                {charges || delivery.available
                  ? "✓ Delivery Available"
                  : "Delivery Status"}
              </strong>

              <p>{quote?.error || (charges ? "This address is covered." : delivery.message)}</p>

              {delivery.distance && (
                <span>
                  {delivery.distance} km from delivery hub
                </span>
              )}
            </div>

            {addressError && (
              <p className="cart-address-error" role="alert">
                {addressError}
              </p>
            )}

            {addressSelecting && (
              <p className="cart-address-loading">
                Updating selected address...
              </p>
            )}
          </section>
        )}

        {/* =====================================
            STAGE 3: PAYMENT
        ===================================== */}

        {checkoutStep === "payment" && (
          <section className="cart-checkout-stage">

            <div className="cart-stage-heading">
              <h2>Choose payment method</h2>

              <p>
                Select your preferred payment method.
              </p>
            </div>

            <div className="cart-payment-address">
              <strong>Delivering to</strong>

              <p>
                {selectedAddress?.label || "Address"} —{" "}
                {getFullAddress(selectedAddress)}
              </p>
              <MapAccess point={selectedAddress}/>

              <button
                type="button"
                onClick={() => setCheckoutStep("address")}
                disabled={paymentLoading}
              >
                Change
              </button>
            </div>

            <div className="cart-payment-methods">
              {sandbox && !split && <button type="button" className={"cart-payment-option "+(selectedPaymentMethod==="sandbox"?"selected":"")}
                onClick={()=>{setSelectedPaymentMethod("sandbox");setCheckoutMessage("");}}>
                <span>Pay online &middot; Cashfree test</span>
                <small>UPI, cards &amp; more. Test only. No real money. Pay within 30 minutes.</small>
              </button>}
              <button
                type="button"
                className={`cart-payment-option ${
                  selectedPaymentMethod === "cod" ? "selected" : ""
                }`}
                onClick={() => {
                  setSelectedPaymentMethod("cod");
                  setCheckoutMessage("");
                }}
              >
                <span>Cash on Delivery</span>
                <small>Pay when your order arrives</small>
              </button>

            </div>

            <div className="cart-payment-summary">
              {deliveryGroups}
              {!split && quote?.rows?.map(item=><div key={item.id} className="cart-bill-row"><span>{item.quantity} × {item.name}{item.rawProductId && " / "+item.unit}</span><strong>{formatPrice(item.quantity*item.price)}</strong></div>)}
              {billRows}
              <div className="cart-bill-row">
                <span>Items ({itemCount})</span>
                <strong>{formatPrice(charges?charges.subtotal/100:subtotal)}</strong>
              </div>

              <div className="cart-bill-divider" />

              <div className="cart-grand-total">
                <strong>{charges?"Payable total":"Estimated subtotal"}</strong>
                <strong>{formatPrice(payableTotal)}</strong>
              </div>
            </div>

            {checkoutMessage && (
              <p className="cart-checkout-error" role="alert">
                {checkoutMessage}
              </p>
            )}
          </section>
        )}

        {checkoutMessage && checkoutStep !== "payment" && (
          <p className="cart-checkout-error" role="alert">
            {checkoutMessage}
          </p>
        )}

      </div>

      {/* =====================================
          SINGLE STICKY BOTTOM ACTION
      ===================================== */}

      <div className="cart-sticky-checkout">

        <div className="cart-sticky-total">
          <strong>{formatPrice(payableTotal)}</strong>
          <span>
            {!charges ? "SUBTOTAL" : checkoutStep === "cart"
              ? "TOTAL"
              : checkoutStep === "address"
              ? "ORDER TOTAL"
              : "TO PAY"}
          </span>
        </div>

        {checkoutStep === "cart" && (
          <button
            type="button"
            className="cart-proceed-button"
            onClick={handleCheckout}
          >
            Choose address <span>›</span>
          </button>
        )}

        {checkoutStep === "address" && (
          <button
            type="button"
            className="cart-proceed-button"
            onClick={handleProceedToPayment}
            disabled={
              !selectedAddress ||
              addressLoading ||
              addressSelecting || !charges
            }
          >
            {addressSelecting || sync.busy
              ? "Updating address..."
              : !charges
              ? "Calculating total..."
              : "Payment"} <span>›</span>
          </button>
        )}

        {checkoutStep === "payment" && (
          <button
            type="button"
            className="cart-proceed-button"
            onClick={handlePlaceOrder}
            aria-busy={paymentLoading}
            disabled={paymentLoading || !charges || (split && selectedPaymentMethod!=="cod") || !Number.isFinite(tipAmount)}
          >
            {paymentLoading
              ? "Placing Order..."
              : selectedPaymentMethod==="sandbox" ? "Continue to test payment" : "Place Order"}
            {!paymentLoading && <span>›</span>}
          </button>
        )}

      </div>
    </main>
  );
}

export default Cart;
function OfferSummary({bill,coupon}) {
  if (!bill.firstBps && !bill.freeAbove && !bill.coupon) return null;
  return <section className="cart-offers" aria-live="polite">
    <strong>Offers for this order</strong>
    {bill.firstBps>0 && <p>{bill.firstBps/100}% off your first order above {formatPrice(bill.firstAbove/100)}.
      {bill.firstApplied && " Applied automatically."}
      {coupon && " Only the better discount applies."}</p>}
    {bill.coupon && <p>{bill.coupon} applied · You save {formatPrice(bill.discount/100)}</p>}
    {bill.freeAbove>0 && <p>{bill.subtotal>=bill.freeAbove || !bill.delivery ? "Free delivery applied" :
      "Add "+formatPrice((bill.freeAbove-bill.subtotal)/100)+" for free delivery"}</p>}
  </section>;
}
