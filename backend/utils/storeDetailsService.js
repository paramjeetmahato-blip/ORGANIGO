const Branch = require("../models/Branch");

const STORE_FIELDS = [
  "_id",
  "organizationId",
  "branchCode",
  "branchName",
  "branchType",
  "phone",
  "email",
  "address",
  "location",
  "managementMode",
  "marketplaceEnabled",
  "deliveryRadiusKm",
  "isDefault",
  "isActive",
  "createdAt",
  "updatedAt"
].join(" ");

async function getStoreDetails(id) {
  if (
    typeof id !== "string" ||
    !/^[a-f0-9]{24}$/i.test(id)
  ) {
    return {
      success: false,
      status: 400,
      message: "Invalid store ID."
    };
  }

  const store = await Branch.findById(id)
    .select(STORE_FIELDS)
    .populate({
      path: "organizationId",
      select: [
        "businessName",
        "organizationCode",
        "approvalStatus",
        "isActive"
      ].join(" "),
      options: { maxTimeMS: 5000 }
    })
    .maxTimeMS(5000)
    .lean();

  if (!store) {
    return {
      success: false,
      status: 404,
      message: "Store not found."
    };
  }

  return {
    success: true,
    status: 200,
    store
  };
}

module.exports = { getStoreDetails };
