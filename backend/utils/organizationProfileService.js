const Organization = require("../models/Organization");

const {
  validateOrganizationProfile
} = require("./organizationProfilePolicy");

async function updateOrganizationProfile(id, body) {
  if (
    typeof id !== "string" ||
    !/^[a-fA-F0-9]{24}$/.test(id)
  ) {
    return {
      success: false,
      status: 400,
      message: "Invalid organization ID."
    };
  }

  if (
    !body ||
    typeof body !== "object" ||
    Array.isArray(body)
  ) {
    return {
      success: false,
      status: 400,
      message: "Invalid profile data."
    };
  }

  const { expectedUpdatedAt, ...profile } = body;

  const version = typeof expectedUpdatedAt === "string"
    ? new Date(expectedUpdatedAt)
    : null;

  if (
    !version ||
    !Number.isFinite(version.getTime()) ||
    version.toISOString() !== expectedUpdatedAt
  ) {
    return {
      success: false,
      status: 400,
      message: "Valid profile version is required."
    };
  }

  let update;

  try {
    update = validateOrganizationProfile(profile);
  } catch (error) {
    return {
      success: false,
      status: 400,
      message: error.message
    };
  }

  const organization = await Organization.findOneAndUpdate(
    {
      _id: id,
      updatedAt: version
    },
    {
      $set: update
    },
    {
      returnDocument: "after",
      runValidators: true
    }
  );

  if (!organization) {
    const exists = await Organization.exists({ _id: id });

    return {
      success: false,
      status: exists ? 409 : 404,
      message: exists
        ? "Organization profile changed. Refresh before editing."
        : "Organization not found."
    };
  }

  return {
    success: true,
    status: 200,
    organization
  };
}

module.exports = {
  updateOrganizationProfile
};
