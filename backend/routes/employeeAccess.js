const router = require("express").Router();

const OrganizationMember = require("../models/OrganizationMember");

const {
  protect,
  authorize
} = require("../middleware/auth");

const {
  getAuthorizedStores
} = require("../middleware/storeAccess");

const {
  ALL_PERMISSIONS,
  getEffectivePermissions
} = require("../config/organizationPermissions");

router.get(
  "/me",
  protect,
  authorize("admin"),
  async (req, res) => {
    try {
      res.set("Cache-Control", "no-store");

      const memberships = await OrganizationMember.find({
        userId: req.user.userId,
        status: "ACTIVE"
      }).lean();

      const permissions = [...new Set(
        memberships.flatMap(getEffectivePermissions)
      )].filter(permission =>
        ALL_PERMISSIONS.includes(permission)
      );

      const results = await Promise.all(
        permissions.map(async permission => ({
          permission,
          stores: await getAuthorizedStores(
            req.user,
            permission
          )
        }))
      );

      const storeMap = new Map();

      for (const result of results) {
        for (const store of result.stores) {
          const id = String(store._id);

          if (!storeMap.has(id)) {
            const member = memberships.find(item =>
              String(item.organizationId) ===
              String(store.organizationId)
            );

            storeMap.set(id, {
              ...store,
              employeeRole: member?.role,
              permissions: []
            });
          }

          storeMap.get(id).permissions.push(
            result.permission
          );
        }
      }

      const stores = [...storeMap.values()];

      return res.json({
        success: true,
        employee: {
          userId: req.user.userId,
          name: req.user.name
        },
        stores
      });

    } catch (error) {
      console.error(
        "Employee Access Error:",
        error.message
      );

      return res.status(error.status || 500).json({
        success: false,
        message: error.status
          ? error.message
          : "Unable to load employee access."
      });
    }
  }
);

module.exports = router;
