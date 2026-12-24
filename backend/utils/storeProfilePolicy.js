const PROFILE_FIELDS = Object.freeze({
  branchName: 150,
  phone: 10,
  email: 254
});

const ADDRESS_FIELDS = Object.freeze({
  addressLine: 300,
  landmark: 150,
  city: 100,
  district: 100,
  state: 100,
  pincode: 6
});

function isObject(value) {
  return value !== null &&
    typeof value === "object" &&
    !Array.isArray(value);
}

function invalid(message) {
  return {
    success: false,
    status: 400,
    message
  };
}

function validateText(value, max) {
  return typeof value === "string" &&
    value.trim().length <= max &&
    // eslint-disable-next-line no-control-regex -- Intentional security control-character validation.
    !/[\x00-\x1F\x7F]/.test(value);
}

function validateStoreProfile(body) {
  if (!isObject(body)) {
    return invalid("Invalid store profile.");
  }

  const allowed = [
    ...Object.keys(PROFILE_FIELDS),
    "address",
    "expectedUpdatedAt"
  ];

  for (const key of Object.keys(body)) {
    if (!allowed.includes(key)) {
      return invalid("Field cannot be updated: " + key);
    }
  }

  const version = body.expectedUpdatedAt;

  if (
    typeof version !== "string" ||
    !Number.isFinite(Date.parse(version)) ||
    new Date(version).toISOString() !== version
  ) {
    return invalid("Valid profile version required.");
  }

  const updates = {};

  for (const [key, max] of Object.entries(PROFILE_FIELDS)) {
    if (!Object.hasOwn(body, key)) continue;

    if (!validateText(body[key], max)) {
      return invalid("Invalid " + key + ".");
    }

    let value = body[key].trim();

    if (key === "branchName" && !value) {
      return invalid("Store name is required.");
    }

    if (
      key === "phone" &&
      value &&
      !/^[6-9]\d{9}$/.test(value)
    ) {
      return invalid("Enter a valid Indian mobile number.");
    }

    if (key === "email") {
      value = value.toLowerCase();

      if (
        value &&
        !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(value)
      ) {
        return invalid("Enter a valid email address.");
      }
    }

    updates[key] = value;
  }

  if (Object.hasOwn(body, "address")) {
    if (!isObject(body.address)) {
      return invalid("Invalid store address.");
    }

    for (const [key, value] of Object.entries(body.address)) {
      if (!Object.hasOwn(ADDRESS_FIELDS, key)) {
        return invalid("Invalid address field: " + key);
      }

      if (!validateText(value, ADDRESS_FIELDS[key])) {
        return invalid("Invalid address " + key + ".");
      }

      const cleaned = value.trim();

      if (
        key === "pincode" &&
        cleaned &&
        !/^[1-9]\d{5}$/.test(cleaned)
      ) {
        return invalid("Enter a valid six-digit pincode.");
      }

      updates["address." + key] = cleaned;
    }
  }

  if (!Object.keys(updates).length) {
    return invalid("No profile changes provided.");
  }

  return {
    success: true,
    expectedUpdatedAt: new Date(version),
    updates
  };
}

module.exports = { validateStoreProfile };
