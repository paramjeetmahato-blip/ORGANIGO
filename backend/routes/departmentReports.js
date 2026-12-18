const router = require("express").Router();
const Order = require("../models/Order");
const { markPacked } = require("../services/packing");
const { protect, authorize } = require("../middleware/auth");
const { assertStoreAccess } = require("../middleware/storeAccess");

const staff = authorize("admin");

router.use(protect, staff);

router.use((req, res, next) => {
  res.set("Cache-Control", "no-store");
  next();
});

function scope(store) {
  return {
    "store.branchId": store._id,
    "store.organizationId": store.organizationId
  };
}

function periodStart(period, now = new Date()) {
  const offset = 330 * 60000;
  const local = new Date(now.getTime() + offset);

  local.setUTCHours(0, 0, 0, 0);

  if (period === "week") {
    const day = (local.getUTCDay() + 6) % 7;
    local.setUTCDate(local.getUTCDate() - day);
  }

  if (period === "month") {
    local.setUTCDate(1);
  }

  return new Date(local.getTime() - offset);
}

function failure(res, error) {
  return res.status(error.status || 500).json({
    success: false,
    message: error.status
      ? error.message
      : "Unable to load department data."
  });
}

// SALES REPORTS

router.get("/:branchId/sales", async (req, res) => {
  try {
    const store = await assertStoreAccess(
      req.user,
      req.params.branchId,
      "VIEW_REPORTS"
    );

    const period = req.query.period || "today";

    if (!["today", "week", "month"].includes(period)) {
      return res.status(400).json({
        success: false,
        message: "Invalid reporting period."
      });
    }

    const now = new Date();
    const from = periodStart(period, now);

    const [report] = await Order.aggregate([
      {
        $match: {
          ...scope(store),
          status: "Delivered",
          paymentMethod: { $in: ["COD", "Cash on Delivery"] }
        }
      },
      {
        $addFields: {
          deliveredAt: {
            $max: {
              $map: {
                input: {
                  $filter: {
                    input: { $ifNull: ["$statusHistory", []] },
                    as: "event",
                    cond: { $eq: ["$$event.status", "Delivered"] }
                  }
                },
                as: "event",
                in: "$$event.updatedAt"
              }
            }
          }
        }
      },
      {
        $match: {
          deliveredAt: { $gte: from, $lte: now }
        }
      },
      {
        $facet: {
          summary: [
            {
              $group: {
                _id: null,
                deliveredOrders: { $sum: 1 },
                grossOrderValue: { $sum: "$total" }
              }
            },
            { $project: { _id: 0 } }
          ],
          products: [
            { $unwind: "$items" },
            {
              $group: {
                _id: {
                  productId: "$items.productId",
                  name: "$items.name",
                  unit: "$items.unit"
                },
                quantity: { $sum: "$items.quantity" },
                salesValue: {
                  $sum: {
                    $multiply: [
                      "$items.price",
                      "$items.quantity"
                    ]
                  }
                }
              }
            },
            { $sort: { salesValue: -1 } },
            { $limit: 20 }
          ]
        }
      }
    ]);

    res.json({
      success: true,
      period,
      from,
      to: now,
      timezone: "Asia/Kolkata",
      summary: report?.summary?.[0] || {
        deliveredOrders: 0,
        grossOrderValue: 0
      },
      products: report?.products || []
    });
  } catch (error) {
    return failure(res, error);
  }
});

// ACCOUNTS TRANSACTIONS

router.get("/:branchId/accounts", async (req, res) => {
  try {
    const store = await assertStoreAccess(
      req.user,
      req.params.branchId,
      "VIEW_ACCOUNTS"
    );

    const filter = scope(store);

    const [transactions, totals] = await Promise.all([
      Order.find(filter)
        .select(
          "orderId store.name total status paymentMethod " +
          "paymentStatus paymentReference paidAt createdAt " +
          "refundStatus refundedAt"
        )
        .sort({ createdAt: -1 })
        .limit(200)
        .lean(),

      Order.aggregate([
        {
          $match: {
            ...filter,
            status: "Delivered",
            paymentMethod: {
              $in: ["COD", "Cash on Delivery"]
            }
          }
        },
        {
          $group: {
            _id: null,
            collected: {
              $sum: {
                $cond: [
                  { $eq: ["$paymentStatus", "Paid"] },
                  "$total",
                  0
                ]
              }
            },
            due: {
              $sum: {
                $cond: [
                  {
                    $in: [
                      "$paymentStatus",
                      ["Pending", "Pending - Cash on Delivery"]
                    ]
                  },
                  "$total",
                  0
                ]
              }
            }
          }
        },
        { $project: { _id: 0 } }
      ])
    ]);

    res.json({
      success: true,
      summary: totals[0] || {
        collected: 0,
        due: 0
      },
      transactions,
      limit: 200
    });
  } catch (error) {
    return failure(res, error);
  }
});

// READ-ONLY PACKING QUEUE

router.get("/:branchId/packing", async (req, res) => {
  try {
    const store = await assertStoreAccess(
      req.user,
      req.params.branchId,
      "VIEW_PACKING"
    );

    const orders = await Order.find({
      ...scope(store),
      status: { $in: ["Confirmed", "Packed"] }
    })
      .select(
        "orderId status orderDate createdAt " +
        "items.name items.quantity items.unit items.sku"
      )
      .sort({ createdAt: 1 })
      .limit(200)
      .lean();

    res.json({
      success: true,
      orders,
      limit: 200
    });
  } catch (error) {
    return failure(res, error);
  }
});

// CONFIRMED ORDER -> PACKED

router.patch(
  "/:branchId/packing/:orderId",
  async (req,res) => {
    try {
      const order = await markPacked({
        user: req.user,
        branchId: req.params.branchId,
        orderId: req.params.orderId
      });

      return res.json({
        success: true,
        message: "Order packed successfully.",
        order
      });
    } catch (error) {
      return failure(res,error);
    }
  }
);

module.exports = router;
