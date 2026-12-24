const BUSINESS_TYPES = Object.freeze([
  "GROCERY",
  "SUPERMARKET",
  "MALL",
  "FRUIT_VEGETABLE",
  "DAIRY",
  "BAKERY",
  "RESTAURANT",
  "OTHER"
]);

const ALLOWED_FIELDS = new Set([
  "businessName",
  "legalName",
  "businessType",
  "email",
  "phone",
  "address"
]);

const ADDRESS_LIMITS = Object.freeze({
  addressLine: 300,
  city: 100,
  district: 100,
  state: 100,
  country: 100,
  pincode: 6
});

function validateText(value, field, max, required = false) {
  if (typeof value !== "string") {
    throw new Error(field + " must be text.");
  }

  const text = value.trim();

  if (required && !text) {
    throw new Error(field + " is required.");
  }

  if (text.length > max) {
    throw new Error(field + " is too long.");
  }

    // eslint-disable-next-line no-control-regex -- Intentional security control-character validation.
  if (/[\x00-\x1f\x7f]/.test(text)) {
    throw new Error(field + " contains invalid characters.");
  }

  return text;
}

function validateOrganizationProfile(body) {
  if (!body || typeof body !== "object" || Array.isArray(body)) {
    throw new Error("Invalid profile data.");
  }

  const update = {};

  for (const field of Object.keys(body)) {
    if (!ALLOWED_FIELDS.has(field)) {
      throw new Error("Field cannot be updated: " + field);
    }

    const value = body[field];

    switch (field) {
      case "businessName":
        update.businessName = validateText(
          value, field, 150, true
        );
        break;

      case "legalName":
        update.legalName = validateText(value, field, 200);
        break;

      case "businessType":
        if (!BUSINESS_TYPES.includes(value)) {
          throw new Error("Invalid business type.");
        }

        update.businessType = value;
        break;

      case "email": {
        const email = validateText(
          value, field, 254
        ).toLowerCase();

        if (email && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
          throw new Error("Invalid business email.");
        }

        update.email = email;
        break;
      }

      case "phone": {
        const phone = validateText(value, field, 10);

        if (phone && !/^[6-9]\d{9}$/.test(phone)) {
          throw new Error("Invalid Indian mobile number.");
        }

        update.phone = phone;
        break;
      }

      case "address":
        if (
          !value ||
          typeof value !== "object" ||
          Array.isArray(value)
        ) {
          throw new Error("Invalid business address.");
        }

        for (const key of Object.keys(value)) {
          if (!Object.hasOwn(ADDRESS_LIMITS, key)) {
            throw new Error("Invalid address field: " + key);
          }

          const text = validateText(
            value[key],
            key,
            ADDRESS_LIMITS[key]
          );

          if (
            key === "pincode" &&
            text &&
            !/^[1-9]\d{5}$/.test(text)
          ) {
            throw new Error("Invalid Indian pincode.");
          }

          if (key === "country" && text !== "India") {
            throw new Error("Only India is currently supported.");
          }

          update["address." + key] = text;
        }

        break;
    }
  }

  if (!Object.keys(update).length) {
    throw new Error("No profile changes provided.");
  }

  return update;
}

module.exports = {
  BUSINESS_TYPES,
  validateOrganizationProfile
};
