import MapAccess from "../components/MapAccess";
import {readLocation} from "../utils/customerLocation";
import {mapUrl} from "../utils/mapUrl.mjs";
import {findAddressPin,lookupPin,olaSearch} from "../services/maps";
import {useBrand} from "../branding/brand";
import AddressRequest from "../components/AddressRequest";
import { coverage } from "../utils/deliveryZones";
import { createPortal } from "react-dom";
import { useCallback, useEffect, useEffectEvent, useRef, useState } from "react";
import { useLocation, useNavigate } from "react-router-dom";

import API_BASE_URL from "../services/api";
import { getToken } from "../utils/auth";
import MapPicker from "../components/Header/MapPicker";

import "../styles/customer/Addresses.css";
import "../styles/customer/Addresses.mobile.css";
import "../styles/customer/Addresses.desktop.css";

const API_URL = `${API_BASE_URL}/api/addresses`;

const DEFAULT_LOCATION = {
  latitude: 22.5504,
  longitude: 85.8025,
};

const EMPTY_FORM = {
  label: "Home",
  fullName: "",
  phone: "",
  houseNo: "",
  floor: "",
  area: "",
  landmark: "",
  city: "Chaibasa",
  state: "Jharkhand",
  pincode: "",
  latitude: null,
  longitude: null,
  isDefault: false,
};

function Addresses({guest=false}) {
  const [sent,setSent]=useState(false);
  const brand = useBrand();
  const navigate = useNavigate();
  const location = useLocation();
  const requestId = useRef(0);

  const returnToCart = !guest && (
    location.state?.returnToCart === true ||
    (location.pathname === "/addresses" && sessionStorage.getItem("organigoCheckoutReturnStep") === "address"));

  const [addresses, setAddresses] = useState([]);
  const [selectedAddressId, setSelectedAddressId] = useState(null);

  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [gpsLoading, setGpsLoading] = useState(false);

  const [draft, setDraft] = useState(null);
  const fromLocation = location.state?.newDeliveryAddress === true;
  const showForm = guest || fromLocation || location.state?.returnToCart === true ||
    (draft !== null && location.state?.addressDraft === draft);
  const openForm = (replace=false) => {
    const id = location.key;
    setDraft(id);
    navigate(location.pathname, { replace, state: { addressDraft: id } });
  };
  const activeEntry = useRef(null);
  useEffect(() => {
    activeEntry.current = location.key;
    return () => { activeEntry.current = null; };
  }, [location.key]);
  useEffect(() => () => { requestId.current++; }, [location.key]);
  const [editingId, setEditingId] = useState(null);

  const [message, setMessage] = useState("");
  const [messageType, setMessageType] = useState("");

  const [recipientType, setRecipientType] = useState("Myself");

  const [searchQuery, setSearchQuery] = useState("");
  const [searchResults, setSearchResults] = useState([]);
  const [searchLoading, setSearchLoading] = useState(false);

  const [largeMap, setLargeMap] = useState(false);
  const [findingPin,setFindingPin] = useState(false);
  const manualFields = useRef(new Set());
  const [initialPin] = useState(()=>{
    if(guest)return null;
    const point=location.state?.entrance || readLocation();
    if (!mapUrl(point) || point.source==="saved-address") return null;
    return {latitude:Number(point.latitude),longitude:Number(point.longitude)};
  });
  const [mapLocation, setMapLocation] = useState(initialPin || DEFAULT_LOCATION);
  const [checkingPin,setCheckingPin] = useState(false);
  const [locationAddress, setLocationAddress] = useState("");

  const [form, setForm] = useState({ ...EMPTY_FORM });
  const findPin = async () => {
    const id = ++requestId.current;
    setCheckingPin(false);
    setFindingPin(true);
    setMessage("");
    try {
      const {latitude,longitude,label} = await findAddressPin(form);
      if (requestId.current !== id) return;
      if (!mapUrl({latitude,longitude})) throw new Error("Invalid map point.");
      setMapLocation({latitude,longitude});
      setForm(prev=>({...prev,latitude:null,longitude:null}));
      setLocationAddress(label);
      setMessage("Area found. Tap your exact entrance on the map to confirm the pin.");
      setMessageType("info");
      setLargeMap(window.matchMedia("(max-width:767px)").matches);
    } catch(error) {
      if (id === requestId.current) {
        setMessage(error.message?.startsWith("Enter your") ? error.message : "Could not find that area. Please tap your entrance on the map.");
        setMessageType("error");
      }
    } finally { setFindingPin(false); }
  };

  // =====================================
  // API REQUEST
  // =====================================

  const request = useCallback(async (url, options = {}) => {
    const token = getToken();

    if (!token) {
      navigate("/login");
      throw new Error("Please login to continue.");
    }

    const response = await fetch(url, {
      ...options,
      headers: {
        ...(options.body
          ? { "Content-Type": "application/json" }
          : {}),
        Authorization: `Bearer ${token}`,
        ...options.headers,
      },
    });

    const data = await response.json();

    if (!response.ok) {
      throw Object.assign(new Error(data.message || "Request failed."),{status:response.status});
    }

    return data;
  }, [navigate]);

  // =====================================
  // ADDRESS CHANGE EVENT
  // =====================================

  const notifyAddressChanged = () => {
    window.dispatchEvent(
      new Event("organigoSavedAddressChanged")
    );
  };

  // =====================================
  // LOAD SAVED ADDRESSES
  // =====================================

  const loadAddresses = useCallback(async () => {
    try {
      const data = await request(API_URL);

      setAddresses(data.addresses || []);
      setSelectedAddressId(data.selectedAddressId || null);
    } catch (error) {
      setMessage(error.message);
      setMessageType("error");
    } finally {
      setLoading(false);
    }
  }, [request]);

  useEffect(() => {
    if(guest)return;
    const timer=setTimeout(loadAddresses,0);
    return ()=>clearTimeout(timer);
  }, [loadAddresses,guest]);

  // =====================================
  // REVERSE GEOCODING
  // =====================================

  const reverseGeocode = async (latitude, longitude) => {
    const currentRequest = ++requestId.current;
    setCheckingPin(true);
    setLocationAddress("Checking your pin...");
    const original = form;
    const preserve = key => manualFields.current.has(key);
    setMessage("");

    try {
      const data = await lookupPin(latitude,longitude);
      if (currentRequest !== requestId.current) return;

      const address = data.address || {};

      const detectedCity =
        address.city ||
        address.town ||
        address.village ||
        address.county ||
        "";

      const detectedArea =
        address.road ||
        address.suburb ||
        address.neighbourhood ||
        address.residential ||
        address.quarter ||
        address.hamlet ||
        address.city_district ||
        address.village ||
        "";

      setLocationAddress(data.display_name || "");

      setForm((previous) => ({
        ...previous,
        houseNo: preserve("houseNo") ? previous.houseNo : (previous.houseNo || address.house_number || ""),
        area: preserve("area") || previous.area !== original.area ? previous.area : (detectedArea || ""),
        landmark: preserve("landmark") ? previous.landmark : (previous.landmark || address.amenity || address.building || ""),
        city: preserve("city") || previous.city !== original.city ? previous.city : (detectedCity || ""),
        state: preserve("state") || previous.state !== original.state ? previous.state : (address.state || ""),
        pincode: preserve("pincode") || previous.pincode !== original.pincode ? previous.pincode : (address.postcode || ""),
        latitude,
        longitude,
      }));
    } catch {
      if(currentRequest!==requestId.current) return;
      setLocationAddress("Pin selected. Check the details below.");
      setMessage(
        "Location detected. Please enter your address details manually."
      );
      setMessageType("info");
    } finally {
      if (currentRequest === requestId.current) setCheckingPin(false);
    }
  };

  // =====================================
  // MAP LOCATION CHANGE
  // =====================================

  const resolveEntrance = useEffectEvent(point => reverseGeocode(point.latitude,point.longitude));
  useEffect(() => {
    if (!fromLocation || !initialPin || !location.state?.entrance) return;
    const timer = setTimeout(() => resolveEntrance(initialPin), 0);
    return () => clearTimeout(timer);
  }, [fromLocation, initialPin, location.state]);

  const handleMapLocationChange = (location) => {
    setMapLocation(location);

    setForm((previous) => ({
      ...previous,
      latitude: location.latitude,
      longitude: location.longitude,
    }));

    reverseGeocode(
      location.latitude,
      location.longitude
    );
  };

  // =====================================
  // GPS LOCATION
  // =====================================

  const handleUseCurrentLocation = () => {
    if (!navigator.geolocation) {
      setMessage("GPS is not supported by this browser.");
      setMessageType("error");
      return;
    }

    setCheckingPin(false);
    const gpsRequest = ++requestId.current;
    setGpsLoading(true);
    setMessage("");

    navigator.geolocation.getCurrentPosition(
      async (position) => {
        if (gpsRequest !== requestId.current) {setGpsLoading(false);return;}
        const location = {
          latitude: position.coords.latitude,
          longitude: position.coords.longitude,
        };

        setMapLocation(location);

        setForm((previous) => ({
          ...previous,
          ...location,
        }));

        await reverseGeocode(
          location.latitude,
          location.longitude
        );

        setGpsLoading(false);
      },

      (error) => {
        setGpsLoading(false);
        if (gpsRequest !== requestId.current) return;

        if (error.code === 1) {
          setMessage("Please allow location permission.");
        } else if (error.code === 3) {
          setMessage("GPS timeout. Please try again.");
        } else {
          setMessage("Unable to detect your location.");
        }

        setMessageType("error");
      },

      {
        enableHighAccuracy: true,
        timeout: 20000,
        maximumAge: 10000,
      }
    );
  };

  // =====================================
  // SEARCH LOCATION
  // =====================================

  useEffect(() => {
    if (searchQuery.trim().length < 3) return;
    const controller=new AbortController();

    const timer = setTimeout(async () => {
      setSearchLoading(true);

      try {
        const suggestions = await olaSearch(searchQuery,controller.signal);
        if (controller.signal.aborted) return;
        setSearchResults(suggestions);
      } catch {
        if(!controller.signal.aborted) setSearchResults([]);
      } finally {
        if(!controller.signal.aborted) setSearchLoading(false);
      }
    }, 700);

    return () => {clearTimeout(timer);controller.abort();};
  }, [searchQuery]);

  // =====================================
  // SELECT SEARCH RESULT
  // =====================================

  const handleSelectSearchResult = async (place) => {
    setLargeMap(false);
    const location = {
      latitude: Number(place.lat),
      longitude: Number(place.lon),
    };

    setMapLocation(location);
    setSearchLoading(false);
    setSearchQuery("");
    setSearchResults([]);

    setForm((previous) => ({
      ...previous,
      ...location,
    }));

    await reverseGeocode(
      location.latitude,
      location.longitude
    );
  };

  // =====================================
  // OPEN ADD ADDRESS
  // =====================================

  const handleAddNew = () => {
    requestId.current++;
    setCheckingPin(false);
    manualFields.current.clear();
    setLargeMap(false);
    setForm({ ...EMPTY_FORM });
    setEditingId(null);
    setRecipientType("Myself");

    setMapLocation(initialPin || DEFAULT_LOCATION);
    setLocationAddress("");
    setSearchQuery("");
    setSearchResults([]);

    setMessage("");
    openForm();

  };

  const initialPinKey = JSON.stringify(initialPin ?? null);
  const [previousPinKey, setPreviousPinKey] = useState(null);

  if (previousPinKey !== initialPinKey) {
    setPreviousPinKey(initialPinKey);

    if (initialPin) {
      setMapLocation(initialPin);
      setLocationAddress("Tap the map to confirm your exact entrance.");
    }
  }

  useEffect(() => {
    if (guest || !showForm || editingId) return;
    let active = true;

    request(`${API_BASE_URL}/api/customer/profile`).then(({ user }) => {
      if (active) setForm(previous => ({
        ...previous,
        fullName: previous.fullName || user?.name || "",
        phone: previous.phone || user?.phone || "",
      }));
    }).catch(() => { /* Manual entry remains available. */ });
    return () => { active = false; };
  }, [showForm, editingId, request,guest]);

  // =====================================
  // EDIT ADDRESS
  // =====================================

  const handleEdit = (address,replace=false) => {
    requestId.current++;
    setCheckingPin(false);
    manualFields.current.clear();
    const location = {
      latitude:
        Number(address.latitude) || DEFAULT_LOCATION.latitude,
      longitude:
        Number(address.longitude) || DEFAULT_LOCATION.longitude,
    };

    setForm({
      label: address.label || "Home",
      fullName: address.fullName || "",
      phone: address.phone || "",
      houseNo: address.houseNo || "",
      floor: address.floor || "",
      area: address.area || "",
      landmark: address.landmark || "",
      city: address.city || "",
      state: address.state || "",
      pincode: address.pincode || "",
      latitude: address.latitude ?? null,
      longitude: address.longitude ?? null,
      isDefault: Boolean(address.isDefault),
    });

    setMapLocation(location);
    setEditingId(address._id);
    setRecipientType("Myself");
    openForm(replace);
    setMessage("");

    setLocationAddress(
      [
        address.houseNo,
        address.area,
        address.city,
        address.state,
        address.pincode,
      ]
        .filter(Boolean)
        .join(", ")
    );
  };

  // =====================================
  const editFromSheet=useEffectEvent(address=>handleEdit(address,true));
  useEffect(()=>{
    if(loading || !location.state?.editAddressId)return;
    const address=addresses.find(item=>item._id===location.state.editAddressId);
    if(!address)return;
    const timer=setTimeout(()=>editFromSheet(address),0);
    return ()=>clearTimeout(timer);
  },[addresses,loading,location.state]);

  // INPUT CHANGE
  // =====================================

  const handleChange = (event) => {
    const { name, value, type, checked } = event.target;
    manualFields.current.add(name);
    if (findingPin && ["houseNo","area","city","state","pincode"].includes(name)) requestId.current++;

    setForm((previous) => ({
      ...previous,
      [name]: type === "checkbox" ? checked : value,
    }));
  };

  // =====================================
  // SAVE ADDRESS
  // =====================================

  const handleSave = async (event) => {
    event.preventDefault();

    if (findingPin || gpsLoading || saving || checkingPin) return;
    if (form.phone && !/^[0-9]{10}$/.test(form.phone)) {
      setMessage("Enter a valid 10-digit mobile number.");
      setMessageType("error");
      return;
    }

    if (!/^[0-9]{6}$/.test(form.pincode)) {
      setMessage("Enter a valid 6-digit PIN code.");
      setMessageType("error");
      return;
    }

    if (
      form.latitude == null || form.longitude == null ||
      !Number.isFinite(Number(form.latitude)) ||
      !Number.isFinite(Number(form.longitude))
    ) {
      setMessage("Please select your location on the map.");
      setMessageType("error");
      return;
    }

    setSaving(true);
    setMessage("");

    const wasEditing = Boolean(editingId);

    try {
      if(guest){
        const {houseNo,floor,landmark,area,city,state,pincode,latitude,longitude}=form;
        if(!window.confirm("Share this address and exact map pin with the person who sent this link?"))return;
        const response=await fetch(API_URL+"/requests/respond",{
          method:"POST",headers:{"Content-Type":"application/json"},credentials:"omit",
          body:JSON.stringify({token:location.hash.slice(1),houseNo,floor,landmark,area,city,state,pincode,latitude,longitude})
        });
        if(!response.ok)throw Error((await response.json()).message||"Could not share address.");
        setSent(true);
        return;
      }
      const check=await fetch(API_BASE_URL+"/api/delivery-settings");
      if(!check.ok) throw new Error("Unable to check delivery. Please retry.");
      const {settings}=await check.json();
      const {distance:km,available}=coverage({latitude:settings.hubLatitude,longitude:settings.hubLongitude,
        radius:settings.deliveryRadiusKm,active:settings.isDeliveryActive,zones:settings.zones},form.latitude,form.longitude);
      if(!Number.isFinite(km)) throw new Error("Please check the pin.");
      const note=available?"Delivery available":"Outside current service area. Save for later";
      if(!window.confirm([form.houseNo,form.area,form.city,form.pincode].filter(Boolean).join(", ")+
        "\n"+note+" · "+km.toFixed(2)+" km from store.\nConfirm this delivery pin?")) return;
      const url = editingId
        ? `${API_URL}/${editingId}`
        : API_URL;

      const data = await request(url, {
        method: editingId ? "PUT" : "POST",
        body: JSON.stringify({ ...form, selectForDelivery: true }),
      });
      setAddresses(data.addresses || []);
      setSelectedAddressId(data.selectedAddressId || null);

      if (activeEntry.current !== location.key) {
        notifyAddressChanged();
        setDraft(null);
        return;
      }
      setDraft(null);
      setEditingId(null);

      notifyAddressChanged();

      if (returnToCart && !wasEditing) {
        navigate("/cart", {
          replace: true,
          state: {
            returnToCart: true,
          },
        });

        return;
      }

      if (fromLocation || location.state?.addressDraft) navigate(-1);
      setMessage(
        wasEditing
          ? "Address updated successfully."
          : "Address saved successfully."
      );

      setMessageType("success");
    } catch (error) {
      setMessage(error.message);
      setMessageType("error");
    } finally {
      setSaving(false);
    }
  };

  // =====================================
  // SELECT DEFAULT ADDRESS
  // =====================================

  const handleSetDefault = async (addressId, selectOnly = false) => {
    if (saving) return;
    setSaving(true);
    try {
      const data = await request(
        `${API_URL}/${addressId}/${selectOnly ? "select" : "default"}`,
        { method: "PATCH" }
      );
      setSelectedAddressId(data.selectedAddressId);
      setAddresses(data.addresses);
      notifyAddressChanged();

      setMessage(selectOnly ? "Delivery address selected." : "Default address updated successfully.");
      setMessageType("success");
    } catch (error) {
      setMessage(error.message);
      setMessageType("error");
    } finally {
      setSaving(false);
    }
  };

  // =====================================
  // DELETE ADDRESS
  // =====================================

  const handleDelete = async (addressId) => {
    if (!window.confirm("Delete this address?")) return;

    try {
      const data = await request(
        `${API_URL}/${addressId}`,
        { method: "DELETE" }
      );

      setAddresses(data.addresses || []);
      setSelectedAddressId(data.selectedAddressId || null);

      notifyAddressChanged();

      setMessage("Address deleted successfully.");
      setMessageType("success");
    } catch (error) {
      setMessage(error.message);
      setMessageType("error");
    }
  };

  // =====================================
  // RESET FORM / BACK
  // =====================================

  const closeForm = () => {
    requestId.current++;
    setDraft(null);
    setLargeMap(false);
    setEditingId(null);
    setMessage("");

    if (returnToCart) {
      navigate("/cart", {
        replace: true,
        state: {
          returnToCart: true,
        },
      });
      return;
    }

    if (fromLocation || location.state?.addressDraft) navigate(-1);
  };

  // =====================================
  // SHARE ADDRESS
  // =====================================

  const handleShareAddress = async (address) => {
    const text = [
      address.fullName,
      address.houseNo,
      address.floor,
      address.area,
      address.landmark,
      address.city,
      address.state,
      address.pincode,
      `Phone: ${address.phone}`,
    ]
      .filter(Boolean)
      .join(", ");

    try {
      if (navigator.share) {
        await navigator.share({
          title: brand.name+" Delivery Address",
          text,
        });
      } else {
        await navigator.clipboard.writeText(text);
        setMessage("Address copied successfully.");
        setMessageType("success");
      }
    } catch (error) {
      if (error.name !== "AbortError") {
        setMessage(error.message);
        setMessageType("error");
      }
    }
  };

  // =====================================
  // REQUEST ADDRESS
  // =====================================

  const applySharedAddress=answer=>{
    requestId.current++;
    setCheckingPin(false);
    setFindingPin(false);
    setGpsLoading(false);
    manualFields.current.clear();
    setForm(prev=>({...prev,...answer,label:"Other",fullName:"",phone:""}));
    setRecipientType("Someone else");
    setMapLocation({latitude:answer.latitude,longitude:answer.longitude});
    setLocationAddress([answer.area,answer.city,answer.pincode].join(", "));
    setMessage("Review this pin and enter the recipient’s contact details before saving.");
  };
  if(guest && (sent || !/^#[a-f0-9]{64}$/.test(location.hash)))
    return <main className="address-received"><h1>{sent?"Address shared":"Invalid link"}</h1>
      <p>{sent?"You can close this page. Your live location is not shared.":"Ask the sender for a new address request."}</p></main>;

  // =====================================
  // ADD / EDIT ADDRESS PAGE
  // =====================================

  if (showForm) {
    const pinProps={fixedPin:true,...mapLocation,onLocationChange:handleMapLocationChange};
    return createPortal(
      <div className="organigo-add-address-page" data-expanded={largeMap}>

        <div className="organigo-add-address-header">

          <button
            type="button"
            aria-label="Close address form" className="organigo-add-address-back"
            onClick={guest?()=>navigate("/shop",{replace:true}):closeForm}
          >
            &larr;
          </button>

          <div className="organigo-address-search-wrapper">

            <input
              aria-label="Search area or street" type="search"
              value={searchQuery}
              onChange={(event) =>
                {setSearchResults([]); setSearchLoading(false); setSearchQuery(event.target.value);}
              }
              placeholder="Search for area, street name..."
              autoComplete="off"
            />

            {searchLoading && (
              <span>Searching...</span>
            )}

            {searchResults.length > 0 && (
              <div className="organigo-address-search-results">

                {searchResults.map((place) => (
                  <button
                    type="button"
                    key={place.place_id}
                    onClick={() =>
                      handleSelectSearchResult(place)
                    }
                  >
                    {place.display_name}
                  </button>
                ))}

              </div>
            )}

          </div>

        </div>

        <div className="organigo-address-map-area">

          <button className="address-expand" type="button" aria-expanded={largeMap}
            onClick={() => setLargeMap(value => !value)}>
            {largeMap ? "Show address form" : "Expand map"}
          </button>
          <span className="pin-help">Move map to set entrance</span>
          <MapPicker {...pinProps}/>

          <button
            type="button"
            className="organigo-address-gps-button"
            onClick={handleUseCurrentLocation}
            disabled={gpsLoading}
            aria-busy={gpsLoading} aria-label={gpsLoading?"Finding location":"Use current location"}
            title="Use current location"
          >
            <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden="true">
              <circle cx="12" cy="12" r="8"/><circle cx="12" cy="12" r="3" fill="currentColor"/>
              <path d="M12 0v4m0 16v4M0 12h4m16 0h4"/>
            </svg>
          </button>

        </div>

        <form
          id="organigo-address-form"
          className="organigo-add-address-content"
          onSubmit={handleSave}
        >

          <div className="entrance-summary" role="status">
            <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden="true">
              <path d="M20 10c0 5-8 12-8 12S4 15 4 10a8 8 0 1 1 16 0Z"/><circle cx="12" cy="10" r="2.5"/>
            </svg>
            <span>{gpsLoading?"Finding current location…":locationAddress || "Tap the map to set your delivery pin"}</span>
          </div>
          {guest?<section className="address-request"><strong>Share your delivery address</strong>
            <p>Only continue if you know the sender. They will receive your address and exact pin once you confirm.</p>
          </section>:!editingId && <AddressRequest request={request} onUse={applySharedAddress}/>}
          {!guest && <section className="organigo-address-section">

            <h3>Save as</h3>

            <div className="organigo-address-choice">

              {["Home", "Work", "Hotel", "Other"].map(
                (label) => (
                  <button
                    type="button"
                    aria-pressed={form.label===label} key={label}
                    className={`organigo-address-label-option ${
                      form.label === label ? "active" : ""
                    }`}
                    onClick={() =>
                      setForm((previous) => ({
                        ...previous,
                        label,
                      }))
                    }
                  >
                    <span className="organigo-address-label-icon">

                      {label === "Home" && (
                        <svg viewBox="0 0 24 24" aria-hidden="true">
                          <path d="M3 10.5 12 3l9 7.5" />
                          <path d="M5.5 9.5V21h13V9.5M9 21v-7h6v7" />
                        </svg>
                      )}

                      {label === "Work" && (
                        <svg viewBox="0 0 24 24" aria-hidden="true">
                          <rect x="3" y="7" width="18" height="14" rx="2" />
                          <path d="M8 7V4h8v3M3 12h18M10 12v2h4v-2" />
                        </svg>
                      )}

                      {label === "Hotel" && (
                        <svg viewBox="0 0 24 24" aria-hidden="true">
                          <path d="M3 20V5M3 16h18v4M3 12h18v4" />
                          <path d="M7 12V9a2 2 0 0 1 4 0v3M15 12V9a2 2 0 0 1 4 0v3" />
                        </svg>
                      )}

                      {label === "Other" && (
                        <svg viewBox="0 0 24 24" aria-hidden="true">
                          <path d="M20 10c0 5-8 11-8 11S4 15 4 10a8 8 0 1 1 16 0Z" />
                          <circle cx="12" cy="10" r="2.5" />
                        </svg>
                      )}

                    </span>

                    <span>{label}</span>
                  </button>
                )
              )}

            </div>

          </section>}

          <section className="organigo-address-section">
            <h3>Address details</h3>
            <div className="organigo-address-field">

              <label htmlFor="delivery-houseNo">Flat, house or building</label>
              <input id="delivery-houseNo" autoComplete="address-line1"
                name="houseNo"
                value={form.houseNo}
                onChange={handleChange}
                placeholder="Flat 2B, building name"
                required
              />

            </div>

            <div className="organigo-address-field">

              <label htmlFor="delivery-floor">Floor (optional)</label>
              <input id="delivery-floor" autoComplete="off"
                name="floor"
                value={form.floor}
                onChange={handleChange}
                placeholder="Ground floor"
              />

            </div>

            <div className="organigo-address-field">

              <label htmlFor="delivery-area">Area or locality</label>
              <input id="delivery-area" autoComplete="address-line2"
                name="area"
                value={form.area}
                onChange={handleChange}
                placeholder="Street, colony or sector"
                required
              />

            </div>

            <div className="organigo-address-field">

              <label htmlFor="delivery-landmark">Landmark (optional)</label>
              <input id="delivery-landmark" autoComplete="off"
                name="landmark"
                value={form.landmark}
                onChange={handleChange}
                placeholder="Near a school or shop"
              />

            </div>

            <div className="organigo-address-location-row">

              <div className="organigo-address-field">

                <label htmlFor="delivery-city">City</label>
              <input id="delivery-city" autoComplete="address-level2"
                  name="city"
                  value={form.city}
                  onChange={handleChange}
                  placeholder="City"
                  required
                />

              </div>

              <div className="organigo-address-field">

                <label htmlFor="delivery-state">State</label>
              <input id="delivery-state" autoComplete="address-level1"
                  name="state"
                  value={form.state}
                  onChange={handleChange}
                  placeholder="State"
                  required
                />

              </div>

              <div className="organigo-address-field">

                <label htmlFor="delivery-pincode">PIN code</label>
              <input id="delivery-pincode" autoComplete="postal-code"
                  name="pincode"
                  type="text"
                  inputMode="numeric"
                  pattern="[0-9]{6}" maxLength="6"
                  value={form.pincode}
                  onChange={handleChange}
                  placeholder="6 digits"
                  required
                />
              </div>
            </div>
            <button type="button" className="find-address-pin" disabled={findingPin || gpsLoading || saving}
              onClick={findPin}>{findingPin ? "Finding address…" : "Find on map"}</button>


          </section>

          {!guest && <><section className="organigo-address-section">

            <h3>
              Delivery contact
            </h3>

            <div className="organigo-address-choice">

              <button
                type="button"
                className={
                  recipientType === "Myself" ? "active" : ""
                }
                onClick={() => setRecipientType("Myself")}
              >
                Myself
              </button>

              <button
                type="button"
                className={
                  recipientType === "Someone else"
                    ? "active"
                    : ""
                }
                onClick={() =>
                  setRecipientType("Someone else")
                }
              >
                Someone else
              </button>

            </div>

          </section>

          <section className="organigo-address-section">

            <h3>Contact details</h3>

            <div className="organigo-address-field address-field-clear">

              <label htmlFor="delivery-fullName">Recipient name</label>
              <input id="delivery-fullName" autoComplete="name"
                name="fullName"
                value={form.fullName}
                onChange={handleChange}
                placeholder="Full name"
                required
              />

              {form.fullName && (
                <button
                  type="button"
                  className="address-clear-button"
                  aria-label="Clear name"
                  onClick={() =>
                    setForm((previous) => ({
                      ...previous,
                      fullName: "",
                    }))
                  }
                >
                  ×
                </button>
              )}

            </div>

            <div className="organigo-address-field address-field-clear">

              <label htmlFor="delivery-phone">Phone (optional)</label>
              <input id="delivery-phone" autoComplete="tel-national"
                name="phone"
                type="tel"
                inputMode="numeric"
                pattern="[0-9]{10}" maxLength="10"
                value={form.phone}
                onChange={handleChange}
                placeholder="10 digits"
              />

              {form.phone && (
                <button
                  type="button"
                  className="address-clear-button"
                  aria-label="Clear phone number"
                  onClick={() =>
                    setForm((previous) => ({
                      ...previous,
                      phone: "",
                    }))
                  }
                >
                  ×
                </button>
              )}

            </div>

          </section></>}

        </form>

        <div className="organigo-address-next">
          {message && <div role="alert" className="address-feedback">{message}</div>}

          <button
            type={largeMap ? "button" : "submit"}
            onClick={largeMap ? event => { event.preventDefault(); setLargeMap(false); } : undefined}
            form="organigo-address-form"
            disabled={saving || findingPin || gpsLoading || checkingPin}
          >
            {largeMap ? "Continue to address details" : guest ? (saving?"Sharing…":"Confirm & share address") : saving
              ? "Saving address..."
              : editingId
              ? "Update & use address"
              : returnToCart ? "Save & return to cart" : "Confirm & save address"}
          </button>

        </div>

      </div>, document.body
    );
  }

  // =====================================
  // LOADING
  // =====================================

  if (loading) {
    return (
      <div className="addresses-loading">
        Loading addresses...
      </div>
    );
  }

  // =====================================
  // MY ADDRESSES PAGE
  // =====================================

  return (
    <div className="addresses-page">

      <div className="addresses-container">

        <header className="book-title">
          <h1>Delivery addresses</h1>
          <p>Choose where you want your orders delivered.</p>
        </header>
        <div className="book-actions">
          <button type="button" onClick={handleAddNew}>
            <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 5v14M5 12h14"/></svg>
            Add new address
          </button>

        </div>
        {addresses.length > 0 && <h2 className="book-count">Saved addresses ({addresses.length})</h2>}

        {message && (
          <p className={`addresses-message ${messageType}`}>
            {message}
          </p>
        )}

        <div className="addresses-list">

          {addresses.length === 0 ? (

            <div className="book-empty">
              <svg viewBox="0 0 164 112" aria-hidden="true" fill="none" strokeLinejoin="round">
                <circle cx="82" cy="53" r="50" fill="#eef5e9"/>
                <g stroke="#296445" strokeWidth="2">
                  <path fill="#fff" d="M25 49l37-11 40 11 37-11v54l-37 11-40-11-37 11z"/>
                  <path stroke="#aac8ac" d="M62 38v54m40-43v54M26 65l36 8 40-9 36 11M40 45l9 25-11 28m92-57-15 29 9 26"/>
                  <path strokeDasharray="3 4" strokeLinecap="round" d="M42 83q14-14 29-4t34 0l16-18"/>
                  <circle cx="42" cy="83" r="3" fill="#194c32"/>
                  <path fill="var(--brand-primary)" d="M82 70S58 45 58 31a24 24 0 1 1 48 0c0 14-24 39-24 39z"/>
                  <path fill="#fff" stroke="none" d="M70 30l12-10 12 10v12h-9v-8h-6v8h-9z"/>
                </g>
                <circle cx="121" cy="61" r="5" fill="var(--brand-secondary)"/>
              </svg>
              <h2>No saved addresses yet</h2>
              <p>Save your home or work address for faster checkout.</p>
            </div>

          ) : (

            addresses.map((address) => (

              <div
                className="organigo-address-card"
                key={address._id}
              >

                <div className="organigo-address-icon">
                  {address.label}
                </div>

                <div className="organigo-address-info">

                  <div className="organigo-address-title">

                    <h3>{address.label}</h3>

                    {address.isDefault && (
                      <span className="organigo-default-badge">
                        DEFAULT
                      </span>
                    )}

                    {String(selectedAddressId) ===
                      String(address._id) && (
                      <span className="organigo-default-badge">
                        SELECTED
                      </span>
                    )}

                  </div>

                  <MapAccess point={address}/>
                  <p className="organigo-address-fullname">
                    {address.fullName}
                  </p>

                  <p className="organigo-address-details">
                    {[
                      address.houseNo,
                      address.floor,
                      address.area,
                      address.landmark,
                      address.city,
                      address.state,
                      address.pincode,
                    ]
                      .filter(Boolean)
                      .join(", ")}
                  </p>

                  <p className="organigo-address-phone">
                    Phone number: <strong>{address.phone}</strong>
                  </p>

                  <div className="organigo-address-actions">
                    {String(selectedAddressId) !== String(address._id) && (
                      <button type="button" disabled={saving} onClick={() => handleSetDefault(address._id, true)}>Deliver here</button>
                    )}

                    <button
                      type="button"
                      onClick={() => handleEdit(address)}
                    >
                      EDIT
                    </button>

                    <button
                      type="button"
                      onClick={() => handleShareAddress(address)}
                    >
                      SHARE
                    </button>

                    {!address.isDefault && (
                      <button
                        type="button"
                        onClick={() =>
                          handleSetDefault(address._id)
                        }
                      >
                        SET DEFAULT
                      </button>
                    )}

                    <button
                      type="button"
                      onClick={() =>
                        handleDelete(address._id)
                      }
                    >
                      DELETE
                    </button>

                  </div>

                </div>

              </div>

            ))

          )}

        </div>

      </div>

    </div>
  );
}

export default Addresses;