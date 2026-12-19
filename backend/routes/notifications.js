const express = require("express");
const Notification = require("../models/Notification");

const {
  protect,
  authorize
} = require("../middleware/auth");

const {
  getAuthorizedStores
} = require("../middleware/storeAccess");

const router = express.Router();

router.use(protect, authorize("admin", "superadmin", "customer", "rider"));

router.use((req, res, next) => {
  res.set("Cache-Control", "no-store");
  next();
});

const permissions = {
  ORDER: "VIEW_ORDERS",
  INVENTORY: "VIEW_INVENTORY",
  PAYMENT: "VIEW_ACCOUNTS",
  REFUND: "VIEW_ACCOUNTS",
  DELIVERY: "MANAGE_DELIVERY"
};

async function notificationScope(req) {
  const recipientId = req.user.userId;

  if (req.user.role === "customer") {
    return {
      recipientId,
      archivedAt: null,
      category: {
        $in: [
          "ORDER",
          "PAYMENT",
          "REFUND",
          "SUBSCRIPTION",
          "KITCHEN",
          "DELIVERY",
          "SECURITY",
          "SYSTEM"
        ]
      }
    };
  }

  if (req.user.role === "rider") {
    return {
      recipientId,
      archivedAt: null,
      category: {
        $in: [
          "ORDER",
          "DELIVERY",
          "PAYMENT",
          "SETTLEMENT",
          "SECURITY",
          "SYSTEM"
        ]
      }
    };
  }

  if (req.user.role === "superadmin") {
    return {
      recipientId,
      archivedAt: null
    };
  }

  const scopes = [
    {
      organizationId: null,
      branchId: null,
      category: { $in: ["SYSTEM", "SECURITY"] }
    }
  ];

  for (const [category, permission] of
       Object.entries(permissions)) {

    const stores = await getAuthorizedStores(
      req.user,
      permission
    );

    for (const store of stores) {
      scopes.push({
        category,
        organizationId: store.organizationId,
        branchId: store._id
      });
    }
  }

  return {
    recipientId,
    archivedAt: null,
    $or: scopes
  };
}

function handleError(res, error) {
  console.error(
    "Notification API:",
    error.name,
    error.status || 500
  );

  return res.status(500).json({
    success: false,
    message: "Unable to process notifications."
  });
}

// LIST NOTIFICATIONS

router.get("/", async (req, res) => {
  try {
    const scope = await notificationScope(req);

    const limit = Math.min(
      50,
      Math.max(
        1,
        parseInt(req.query.limit, 10) || 30
      )
    );

    const [notifications, unreadCount] =
      await Promise.all([
        Notification.find(scope)
          .select(
            "category priority title message " +
            "referenceId readAt createdAt"
          )
          .sort({ createdAt: -1, _id: -1 })
          .limit(limit)
          .lean(),

        Notification.countDocuments({
          ...scope,
          readAt: null
        })
      ]);

    res.json({
      success: true,
      notifications,
      unreadCount
    });

  } catch (error) {
    handleError(res, error);
  }
});

// MARK ALL AS READ

router.patch("/read-all", async (req, res) => {
  try {
    const scope = await notificationScope(req);

    const result = await Notification.updateMany(
      {
        ...scope,
        readAt: null
      },
      {
        $set: { readAt: new Date() }
      }
    );

    res.json({
      success: true,
      updated: result.modifiedCount
    });

  } catch (error) {
    handleError(res, error);
  }
});

// MARK ONE AS READ

router.patch("/:id/read", async (req, res) => {
  try {
    if (!/^[a-fA-F0-9]{24}$/.test(req.params.id)) {
      return res.status(400).json({
        success: false,
        message: "Invalid notification ID."
      });
    }

    const scope = await notificationScope(req);

    const notification =
      await Notification.findOneAndUpdate(
        {
          ...scope,
          _id: req.params.id,
          readAt: null
        },
        {
          $set: { readAt: new Date() }
        },
        {
          returnDocument: "after"
        }
      );

    if (!notification) {
      const exists = await Notification.exists({
        ...scope,
        _id: req.params.id
      });

      if (!exists) {
        return res.status(404).json({
          success: false,
          message: "Notification not found."
        });
      }
    }

    res.json({ success: true });

  } catch (error) {
    handleError(res, error);
  }
});

module.exports = router;
