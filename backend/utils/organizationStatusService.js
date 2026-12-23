const Organization = require("../models/Organization");

const {
  getOrganizationTransition
} = require("./organizationStatusPolicy");

async function updateOrganizationStatus(id, action) {
  const transition = getOrganizationTransition(action);

  if (!transition) {
    return {
      success: false,
      status: 400,
      message: "Invalid organization action."
    };
  }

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

  const organization = await Organization.findOneAndUpdate(
    {
      _id: id,
      approvalStatus: transition.from
    },
    {
      $set: {
        approvalStatus: transition.to,
        isActive: transition.isActive
      }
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
        ? "Organization status has changed. Refresh and try again."
        : "Organization not found."
    };
  }

  return {
    success: true,
    status: 200,
    organization,
    transition
  };
}

module.exports = {
  updateOrganizationStatus
};
