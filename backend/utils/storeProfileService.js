const Branch = require("../models/Branch");

const {
  validateStoreProfile
} = require("./storeProfilePolicy");

function failure(status, message) {
  return {
    success: false,
    status,
    message
  };
}

async function updateStoreProfile(id, body) {
  if (
    typeof id !== "string" ||
    !/^[a-f0-9]{24}$/i.test(id)
  ) {
    return failure(400, "Invalid store ID.");
  }

  const validation = validateStoreProfile(body);

  if (!validation.success) {
    return validation;
  }

  const {
    updates,
    expectedUpdatedAt
  } = validation;

  const addressChanged = Object.keys(updates)
    .some(key => key.startsWith("address."));

  const filter = {
    _id: id,
    updatedAt: expectedUpdatedAt
  };

  if (addressChanged) {
    filter.marketplaceEnabled = false;
  }

  const updatedAt = new Date(
    Math.max(
      Date.now(),
      expectedUpdatedAt.getTime() + 1
    )
  );

  const store = await Branch.findOneAndUpdate(
    filter,
    {
      $set: {
        ...updates,
        updatedAt
      }
    },
    {
      returnDocument: "after",
      runValidators: true,
      timestamps: false
    }
  )
    .select("_id updatedAt")
    .maxTimeMS(5000)
    .lean();

  if (store) {
    return {
      success: true,
      status: 200,
      store
    };
  }

  const existing = await Branch.findById(id)
    .select("_id updatedAt marketplaceEnabled")
    .maxTimeMS(5000)
    .lean();

  if (!existing) {
    return failure(404, "Store not found.");
  }

  if (
    new Date(existing.updatedAt).getTime() !==
    expectedUpdatedAt.getTime()
  ) {
    return failure(
      409,
      "Store profile has changed. Refresh and try again."
    );
  }

  if (
    addressChanged &&
    existing.marketplaceEnabled !== false
  ) {
    return failure(
      409,
      "Disable marketplace delivery before changing the store address."
    );
  }

  return failure(
    409,
    "Store configuration has changed. Refresh and try again."
  );
}

module.exports = { updateStoreProfile };
