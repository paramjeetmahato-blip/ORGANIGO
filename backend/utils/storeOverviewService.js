const Branch = require("../models/Branch");

const {
  parseStoreOverviewQuery
} = require("./storeOverviewPolicy");

async function getStoreOverview(query) {
  let options;

  try {
    options = parseStoreOverviewQuery(query);
  } catch (error) {
    return {
      success: false,
      status: 400,
      message: error.message
    };
  }

  const { filter, page, limit, skip } = options;

  const [stores, total, groups] = await Promise.all([

    Branch.find(filter)
      .select(
        "_id organizationId branchCode branchName " +
        "branchType address location managementMode " +
        "marketplaceEnabled deliveryRadiusKm " +
        "isDefault isActive createdAt updatedAt"
      )
      .populate({
        path: "organizationId",
        select: "businessName organizationCode approvalStatus isActive",
        options: { maxTimeMS: 5000 }
      })
      .sort({ createdAt: -1, _id: -1 })
      .skip(skip)
      .limit(limit)
      .maxTimeMS(5000)
      .lean(),

    Branch.countDocuments(filter)
      .maxTimeMS(5000),

    Branch.aggregate([
      {
        $group: {
          _id: {
            type: "$branchType",
            active: "$isActive"
          },
          count: { $sum: 1 }
        }
      }
    ]).option({ maxTimeMS: 5000 })

  ]);

  const statistics = {
    total: 0,
    active: 0,
    inactive: 0,
    own: 0,
    franchise: 0,
    partner: 0
  };

  for (const group of groups) {
    statistics.total += group.count;

    if (group._id.active === true) {
      statistics.active += group.count;
    } else {
      statistics.inactive += group.count;
    }

    switch (group._id.type) {
      case "OWN":
        statistics.own += group.count;
        break;

      case "FRANCHISE":
        statistics.franchise += group.count;
        break;

      case "PARTNER":
        statistics.partner += group.count;
        break;
    }
  }

  return {
    success: true,
    status: 200,
    stores,
    statistics,
    pagination: {
      page,
      limit,
      total,
      totalPages: Math.ceil(total / limit)
    }
  };
}

module.exports = {
  getStoreOverview
};
