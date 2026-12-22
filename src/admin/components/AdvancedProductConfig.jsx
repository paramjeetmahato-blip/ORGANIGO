import PricePreview from "./PricePreview";
import { useState } from "react";
import API_BASE_URL from "../../services/api";
import { getToken } from "../../utils/auth";

const newVariant = () => ({
  name: "",
  packQuantity: "1",
  packUnit: "KG",
  purchasePrice: "",
  sellingPrice: "",
  mrp: "",
  packagingCharge: "0",
  bulkPriceTiers: [],
});

const newPreparation = () => ({
  name: "",
  code: "",
  charge: "0",
  chargeBasis: "PER_PACK",
  preparationTimeMinutes: "0",
  isActive: true,
});

const paise = value => {
  const text = String(value).trim();
  if (!/^\d+(\.\d{1,2})?$/.test(text)) {
    throw new Error("Enter valid prices with up to two decimal places.");
  }
  const [whole, fraction = ""] = text.split(".");
  const amount = Number(whole) * 100 + Number(fraction.padEnd(2, "0"));
  if (!Number.isSafeInteger(amount)) {
    throw new Error("Price exceeds supported limits.");
  }
  return amount;
};

export default function AdvancedProductConfig({ branchId }) {
  const [enabled, setEnabled] = useState(false);
  const [baseStockUnit, setBaseStockUnit] = useState("GRAM");
  const [inventoryMode, setInventoryMode] = useState("SHARED");
  const [variants, setVariants] = useState([newVariant()]);
  const [preparationEnabled, setPreparationEnabled] = useState(false);
  const [preparationOptions, setPreparationOptions] = useState([]);
  const [bulkEnabled, setBulkEnabled] = useState(false);
  const [margin, setMargin] = useState("10");

  const [purchaseMode, setPurchaseMode] = useState("ONE_TIME");
  const [frequencies, setFrequencies] = useState(["DAILY"]);
  const [discountType, setDiscountType] = useState("NONE");
  const [discountValue, setDiscountValue] = useState("0");
  const [duration, setDuration] = useState("1");
  const [capacity, setCapacity] = useState("100");
  const [allowPause, setAllowPause] = useState(true);
  const [allowSkip, setAllowSkip] = useState(true);

  const subscriptionEnabled = purchaseMode !== "ONE_TIME";

  const frequencyOptions = [
    ["DAILY", "Daily"],
    ["ALTERNATE_DAYS", "Alternate days"],
    ["WEEKLY", "Weekly"],
    ["MONTHLY", "Monthly"],
    ["CUSTOM_DAYS", "Custom days"],
  ];

  const toggleFrequency = frequency => {
    setFrequencies(previous =>
      previous.includes(frequency)
        ? previous.filter(item => item !== frequency)
        : [...previous, frequency]
    );
    setMessage(null);
  };

  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState(null);

  const updateVariant = (index, field, value) => {
    setVariants(previous => previous.map((variant, i) =>
      i === index ? {...variant, [field]: value} : variant
    ));
    setMessage(null);
  };

  const updatePreparation = (index, field, value) => {
    setPreparationOptions(previous => previous.map((option, i) =>
      i === index ? {...option, [field]: value} : option
    ));
    setMessage(null);
  };

  const units = {
    GRAM: ["GRAM", "KG", "MG", "QUINTAL", "TONNE"],
    MILLILITRE: ["ML", "LITRE"],
    PIECE: ["PIECE", "DOZEN", "HALF_DOZEN", "PAIR"],
  };

  const validate = async () => {
    if (busy) return;
    setBusy(true);
    setMessage(null);

    try {
      const configuration = {
        subscription: {
          purchaseMode,
          enabled: subscriptionEnabled,
          allowedFrequencies: subscriptionEnabled
            ? frequencies : [],
          discountType: subscriptionEnabled
            ? discountType : "NONE",
          discountValue: subscriptionEnabled &&
            discountType !== "NONE"
              ? paise(discountValue) : 0,
          minimumDurationDays: Number(duration),
          maximumSubscribers: Number(capacity),
          allowPause,
          allowSkip,
          paymentMode: "PER_DELIVERY",
        },

        baseStockUnit,
        inventoryMode,
        preparationEnabled,
        bulkEnabled,
        minimumMarginBps: paise(margin),
        weightBasis: "BEFORE_PREPARATION",

        variants: variants.map(variant => ({
          name: variant.name,
          packQuantity: Number(variant.packQuantity),
          packUnit: variant.packUnit,
          purchasePaise: paise(variant.purchasePrice),
          sellingPaise: paise(variant.sellingPrice),
          mrpPaise: paise(variant.mrp),
          packagingChargePaise: paise(variant.packagingCharge),
          bulkPriceTiers: bulkEnabled
            ? variant.bulkPriceTiers.map(tier => ({
                minQuantity: Number(tier.minQuantity),
                unitPaise: paise(tier.price),
              }))
            : [],
        })),

        preparationOptions: preparationEnabled
          ? preparationOptions.map(option => ({
              name: option.name,
              code: option.code,
              chargePaise: paise(option.charge),
              chargeBasis: option.chargeBasis,
              preparationTimeMinutes:
                Number(option.preparationTimeMinutes),
              isActive: option.isActive,
            }))
          : [],
      };

      const response = await fetch(
        `${API_BASE_URL}/api/products/admin/validate-configuration`,
        {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
            Authorization: `Bearer ${getToken()}`,
            "X-Store-Id": branchId,
          },
          body: JSON.stringify(configuration),
        }
      );

      const data = await response.json();

      if (!response.ok || !data.success) {
        throw new Error(data.message || "Validation failed.");
      }

      setMessage({
        success: true,
        text: "Configuration validated. Saving is not enabled yet.",
      });
    } catch (error) {
      setMessage({success: false, text: error.message});
    } finally {
      setBusy(false);
    }
  };

  return (
    <section className="pi-variant-section">
      <h3>Advanced Product Configuration</h3>
      <p>Configure pack sizes, bulk prices and preparation services.</p>

      <label className="pi-field">
        <span>
          <input
            type="checkbox"
            checked={enabled}
            onChange={event => {
              setEnabled(event.target.checked);
              setMessage(null);
            }}
          />
          {" "}Enable advanced configuration preview
        </span>
      </label>

      {enabled && (
        <fieldset disabled={busy} style={{border: 0, padding: 0}}>
          <p role="status">
            Testing mode — configuration is not saved or published.
          </p>

          <div className="pi-form-grid">
            <label className="pi-field">
              Stock measurement
              <select
                value={baseStockUnit}
                onChange={event => {
                  const unit = event.target.value;
                  setBaseStockUnit(unit);
                  setVariants(previous => previous.map(variant => ({
                    ...variant,
                    packUnit: units[unit][0],
                  })));
                  setPreparationOptions([]);
                  setMessage(null);
                }}
              >
                <option value="GRAM">Weight</option>
                <option value="MILLILITRE">Volume</option>
                <option value="PIECE">Pieces</option>
              </select>
            </label>

            <label className="pi-field">
              Inventory mode
              <select value={inventoryMode}
                onChange={event => {
                  setInventoryMode(event.target.value);
                  setMessage(null);
                }}>
                <option value="SHARED">Shared inventory</option>
                <option value="VARIANT">Variant-wise inventory</option>
              </select>
            </label>

            <label className="pi-field">
              Minimum profit margin (%)
              <input type="number" min="0" max="99.99" step="0.01"
                value={margin}
                onChange={event => {
                  setMargin(event.target.value);
                  setMessage(null);
                }}/>
            </label>
          </div>

          <h3>Quantity Variants</h3>

          {variants.map((variant, index) => (
            <div className="pi-variant-card" key={index}>
              <div className="pi-variant-heading">
                <h4>Pack size {index + 1}</h4>
                <button type="button" className="pi-remove-btn"
                  disabled={variants.length === 1}
                  onClick={() => {
                    setVariants(previous =>
                      previous.filter((_, i) => i !== index));
                    setMessage(null);
                  }}>
                  Remove
                </button>
              </div>

              <div className="pi-form-grid">
                <label className="pi-field">
                  Variant name
                  <input value={variant.name}
                    placeholder="Example: 500 g"
                    onChange={event =>
                      updateVariant(index, "name", event.target.value)}/>
                </label>

                <label className="pi-field">
                  Pack quantity
                  <input type="number" min="0.001" step="any"
                    value={variant.packQuantity}
                    onChange={event =>
                      updateVariant(index, "packQuantity", event.target.value)}/>
                </label>

                <label className="pi-field">
                  Unit
                  <select value={variant.packUnit}
                    onChange={event =>
                      updateVariant(index, "packUnit", event.target.value)}>
                    {units[baseStockUnit].map(unit =>
                      <option key={unit}>{unit}</option>
                    )}
                  </select>
                </label>

                {[
                  ["purchasePrice", "Purchase price (₹)"],
                  ["sellingPrice", "Selling price (₹)"],
                  ["mrp", "MRP (₹)"],
                  ["packagingCharge", "Packaging charge (₹)"],
                ].map(([field, label]) => (
                  <label className="pi-field" key={field}>
                    {label}
                    <input type="number" min="0" step="0.01"
                      value={variant[field]}
                      onChange={event =>
                        updateVariant(index, field, event.target.value)}/>
                  </label>
                ))}
              </div>

              {bulkEnabled && (
                <div className="pi-tier-section">
                  <h4>Bulk discounts</h4>

                  {variant.bulkPriceTiers.map((tier, tierIndex) => (
                    <div className="pi-form-grid" key={tierIndex}>
                      {[
                        ["minQuantity", "Minimum packs"],
                        ["price", "Discounted price per pack (₹)"],
                      ].map(([field, label]) => (
                        <label className="pi-field" key={field}>
                          {label}
                          <input type="number"
                            value={tier[field]}
                            min={field === "minQuantity" ? 2 : 0.01}
                            step={field === "minQuantity" ? 1 : 0.01}
                            onChange={event =>
                              updateVariant(index, "bulkPriceTiers",
                                variant.bulkPriceTiers.map((item, i) =>
                                  i === tierIndex
                                    ? {...item, [field]: event.target.value}
                                    : item
                                )
                              )}/>
                        </label>
                      ))}

                      <button type="button" className="pi-remove-btn"
                        onClick={() =>
                          updateVariant(index, "bulkPriceTiers",
                            variant.bulkPriceTiers.filter((_, i) =>
                              i !== tierIndex))}>
                        Remove tier
                      </button>
                    </div>
                  ))}

                  <button type="button" className="pi-secondary-btn"
                    disabled={variant.bulkPriceTiers.length >= 20}
                    onClick={() =>
                      updateVariant(index, "bulkPriceTiers", [
                        ...variant.bulkPriceTiers,
                        {minQuantity: "2", price: ""},
                      ])}>
                    + Add bulk price
                  </button>
                </div>
              )}
            </div>
          ))}

          <button type="button" className="pi-secondary-btn"
            disabled={variants.length >= 50}
            onClick={() => {
              setVariants(previous => [
                ...previous,
                {...newVariant(), packUnit: units[baseStockUnit][0]},
              ]);
              setMessage(null);
            }}>
            + Add quantity variant
          </button>

          <div className="pi-checkbox-grid">
            <label>
              <input type="checkbox" checked={bulkEnabled}
                onChange={event => {
                  setBulkEnabled(event.target.checked);
                  setMessage(null);
                }}/>
              Enable bulk discounts
            </label>

            <label>
              <input type="checkbox" checked={preparationEnabled}
                onChange={event => {
                  setPreparationEnabled(event.target.checked);
                  setMessage(null);
                }}/>
              Enable cutting and preparation
            </label>
          </div>

          {preparationEnabled && (
            <div className="pi-tier-section">
              <h3>Preparation Options</h3>

              {preparationOptions.map((option, index) => (
                <div className="pi-variant-card" key={index}>
                  <div className="pi-form-grid">
                    {[
                      ["name", "Option name"],
                      ["code", "Option code"],
                      ["charge", "Charge (₹)"],
                      ["preparationTimeMinutes", "Preparation time (minutes)"],
                    ].map(([field, label]) => (
                      <label className="pi-field" key={field}>
                        {label}
                        <input value={option[field]}
                          onChange={event =>
                            updatePreparation(index, field,
                              field === "code"
                                ? event.target.value.toUpperCase()
                                : event.target.value)}/>
                      </label>
                    ))}

                    <label className="pi-field">
                      Charge basis
                      <select value={option.chargeBasis}
                        onChange={event =>
                          updatePreparation(index, "chargeBasis",
                            event.target.value)}>
                        <option value="PER_PACK">Per pack</option>
                        {baseStockUnit === "GRAM" &&
                          <option value="PER_KG">Per kg</option>}
                        {baseStockUnit === "PIECE" &&
                          <option value="PER_PIECE">Per piece</option>}
                      </select>
                    </label>
                  </div>

                  <button type="button" className="pi-remove-btn"
                    onClick={() => {
                      setPreparationOptions(previous =>
                        previous.filter((_, i) => i !== index));
                      setMessage(null);
                    }}>
                    Remove option
                  </button>
                </div>
              ))}

              <button type="button" className="pi-secondary-btn"
                disabled={preparationOptions.length >= 30}
                onClick={() => {
                  setPreparationOptions(previous => [
                    ...previous, newPreparation(),
                  ]);
                  setMessage(null);
                }}>
                + Add preparation option
              </button>
            </div>
          )}


          <div className="pi-variant-card"
            onChange={() => setMessage(null)}>

            <h3>Subscription & Recurring Delivery</h3>

            <p>
              Offer regular deliveries of fresh food,
              groceries and daily essentials.
            </p>

            <label className="pi-field">
              Purchase mode
              <select value={purchaseMode}
                onChange={event =>
                  setPurchaseMode(event.target.value)}>
                <option value="ONE_TIME">
                  One-time purchase
                </option>
                <option value="SUBSCRIPTION_ONLY">
                  Subscription only
                </option>
                <option value="BOTH">
                  One-time purchase & Subscription
                </option>
              </select>
            </label>

            {subscriptionEnabled && (
              <>
                <h4>Delivery Frequency</h4>

                <div className="pi-checkbox-grid">
                  {frequencyOptions.map(([value, label]) => (
                    <label key={value}>
                      <input type="checkbox"
                        checked={frequencies.includes(value)}
                        onChange={() => toggleFrequency(value)}
                      />
                      {" "}{label}
                    </label>
                  ))}
                </div>

                <h4>Subscription Pricing</h4>

                <div className="pi-form-grid">

                  <label className="pi-field">
                    Discount type
                    <select value={discountType}
                      onChange={event => {
                        setDiscountType(event.target.value);
                        setDiscountValue("0");
                      }}>
                      <option value="NONE">No discount</option>
                      <option value="FIXED">Fixed amount</option>
                      <option value="PERCENTAGE">Percentage</option>
                    </select>
                  </label>

                  {discountType !== "NONE" && (
                    <label className="pi-field">
                      {discountType === "FIXED"
                        ? "Discount per pack (₹)"
                        : "Discount (%)"}
                      <input type="number"
                        min="0"
                        max={discountType === "PERCENTAGE"
                          ? "99.99" : undefined}
                        step="0.01"
                        value={discountValue}
                        onChange={event =>
                          setDiscountValue(event.target.value)}
                      />
                    </label>
                  )}

                  <label className="pi-field">
                    Minimum duration (days)
                    <input type="number"
                      min="1" max="365" step="1"
                      value={duration}
                      onChange={event =>
                        setDuration(event.target.value)}
                    />
                  </label>

                  <label className="pi-field">
                    Maximum subscribers
                    <input type="number"
                      min="1" max="100000" step="1"
                      value={capacity}
                      onChange={event =>
                        setCapacity(event.target.value)}
                    />
                  </label>

                  <label className="pi-field">
                    Payment mode
                    <select value="PER_DELIVERY" disabled>
                      <option value="PER_DELIVERY">
                        Pay per delivery
                      </option>
                    </select>
                  </label>

                </div>

                <h4>Customer Controls</h4>

                <div className="pi-checkbox-grid">

                  <label>
                    <input type="checkbox"
                      checked={allowPause}
                      onChange={event =>
                        setAllowPause(event.target.checked)}
                    />
                    {" "}Allow pause & resume
                  </label>

                  <label>
                    <input type="checkbox"
                      checked={allowSkip}
                      onChange={event =>
                        setAllowSkip(event.target.checked)}
                    />
                    {" "}Allow skip delivery
                  </label>

                </div>

                <p>
                  Subscription and bulk discounts are not
                  combined. Prices are validated by the server.
                </p>

                <p>
                  Configuration preview only.
                  Recurring orders and AutoPay are not active.
                </p>
              </>
            )}
          </div>

          <p>Stock weight is measured before cutting or preparation.</p>

          <PricePreview variants={variants} options={preparationEnabled ? preparationOptions : []} bulk={bulkEnabled} />
          <button type="button" className="pi-primary-btn"
            disabled={busy} onClick={validate}>
            {busy ? "Validating..." : "Validate configuration"}
          </button>

          {message && (
            <div role="status"
              className={`pi-message ${message.success ? "success" : "error"}`}>
              {message.text}
            </div>
          )}
        </fieldset>
      )}
    </section>
  );
}
