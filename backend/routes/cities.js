const router = require("express").Router();
const City = require("../models/City");
const { protect, authorize } = require("../middleware/auth");

router.use(protect, authorize("superadmin"));

router.use((req, res, next) => {
  res.set("Cache-Control", "no-store");
  next();
});

router.get("/", async (req, res) => {
  try {
    const cities = await City.find()
      .sort({ cityName: 1 })
      .lean();

    res.json({ success: true, cities });
  } catch {
    res.status(503).json({
      success: false,
      message: "Unable to load cities."
    });
  }
});

router.post("/", async (req, res) => {
  try {
    const { cityCode, cityName, district, state } =
      req.body || {};

    const validText = value =>
      typeof value === "string" &&
      value.trim().length >= 2 &&
      value.trim().length <= 80;

    if (![cityCode, cityName, district, state]
      .every(validText) ||
      !/^[A-Z0-9_-]{2,40}$/i.test(cityCode.trim())) {
      return res.status(400).json({
        success: false,
        message: "Invalid city details."
      });
    }

    const city = await City.create({
      cityCode: cityCode.trim().toUpperCase(),
      cityName: cityName.trim(),
      district: district.trim(),
      state: state.trim(),
      country: "India",
      status: "PLANNED",
      createdBy: req.user.userId
    });

    res.status(201).json({ success: true, city });
  } catch (error) {
    res.status(error.code === 11000 ? 409 : 503).json({
      success: false,
      message: error.code === 11000
        ? "City code already exists."
        : "Unable to create city."
    });
  }
});


const User = require("../models/User");
const CityMembership = require("../models/CityMembership");

const validId = value =>
  typeof value === "string" &&
  /^[a-f0-9]{24}$/i.test(value);

router.post("/:id/managers", async (req, res) => {
  try {
    const cityId = req.params.id;
    const { userId } = req.body || {};

    if (!validId(cityId) || !validId(userId)) {
      return res.status(400).json({
        success: false,
        message: "Invalid city or employee ID."
      });
    }

    const membership = await mongoose.connection.transaction(
      async session => {
        const city = await City.findById(cityId)
          .session(session);

        if (!city || city.status === "SUSPENDED") {
          throw assignmentError(
            "Available city not found.", 404
          );
        }

        const user = await User.findOneAndUpdate({
          _id: userId,
          role: "admin",
          isActive: true,
          adminTotp: { $type: "string", $ne: "" }
        }, {
          $set: { staffAccessMode: "CITY_MANAGED" }
        }, {
          session,
          runValidators: true,
          returnDocument: "after"
        }).select("_id");

        if (!user) {
          throw assignmentError(
            "Select an active admin with Authenticator.",
            400
          );
        }

        const [created] = await CityMembership.create([{
          cityId,
          userId,
          role: "OPERATIONS_MANAGER",
          status: "SUSPENDED",
          assignedBy: req.user.userId
        }], { session });

        await recordSecurityEvent({
          actorId:req.user.userId,
          actorRole:"superadmin",
          event:"CITY_MANAGER_ASSIGNED",
          outcome:"SUCCESS",
          targetId:created._id
        },req,session);

        await revokeManagerSessions(userId,session);

        return created;
      }
    );

    return res.status(201).json({
      success: true,
      membership,
      message: "Manager assigned. Activation pending."
    });

  } catch (error) {
    return res.status(
      error.assignmentStatus ||
      (error.code === 11000 ? 409 : 503)
    ).json({
      success: false,
      message: error.assignmentStatus
        ? error.message
        : error.code === 11000
          ? "Manager already assigned to this city."
          : "Unable to assign city manager."
    });
  }
});

router.get("/:id/managers", async (req, res) => {
  try {
    if (!validId(req.params.id)) {
      return res.status(400).json({
        success: false,
        message: "Invalid city ID."
      });
    }

    const managers = await CityMembership.find({
      cityId: req.params.id
    })
      .populate("userId", "name phone role isActive")
      .sort({ createdAt: -1 })
      .lean();

    return res.json({ success: true, managers });

  } catch {
    return res.status(503).json({
      success: false,
      message: "Unable to load city managers."
    });
  }
});


const Branch = require("../models/Branch");

router.get("/:id/branches", async (req, res) => {
  try {
    if (!validId(req.params.id)) {
      return res.status(400).json({
        success: false,
        message: "Invalid city ID."
      });
    }

    if (!await City.exists({ _id: req.params.id })) {
      return res.status(404).json({
        success: false,
        message: "City not found."
      });
    }

    const branches = await Branch.find({
      cityId: req.params.id
    })
      .select("_id branchName branchCode branchType address cityId isActive")
      .sort({ branchName: 1 })
      .lean();

    return res.json({ success: true, branches });

  } catch {
    return res.status(503).json({
      success: false,
      message: "Unable to load city branches."
    });
  }
});

router.get("/branches/unassigned", async (req, res) => {
  try {
    const branches = await Branch.find({
      cityId: null
    })
      .select("_id branchName branchCode branchType address isActive")
      .sort({ branchName: 1 })
      .lean();

    return res.json({ success: true, branches });

  } catch {
    return res.status(503).json({
      success: false,
      message: "Unable to load unassigned branches."
    });
  }
});


// CITY_BRANCH_ASSIGNMENT_V1

const mongoose = require("mongoose");

const {
  matchesCityAddress,
  isAssignableCity,
  isManagingBranch
} = require("../utils/cityBranchPolicy");

const {
  recordSecurityEvent
} = require("../utils/securityAuditService");

function assignmentError(message, status) {
  return Object.assign(new Error(message), {
    assignmentStatus: status
  });
}

router.patch("/:id/branches/:branchId", async (req, res) => {
  try {
    const cityId = req.params.id;
    const branchId = req.params.branchId;

    if (!validId(cityId) || !validId(branchId)) {
      return res.status(400).json({
        success: false,
        message: "Invalid city or branch ID."
      });
    }

    const result = await mongoose.connection.transaction(
      async session => {

        const city = await City.findById(cityId)
          .session(session).lean();

        if (!city) {
          throw assignmentError("City not found.", 404);
        }

        if (!isAssignableCity(city)) {
          throw assignmentError("City unavailable.", 409);
        }

        const branch = await Branch.findById(branchId)
          .session(session).lean();

        if (!branch) {
          throw assignmentError("Branch not found.", 404);
        }

        if (branch.cityId &&
            String(branch.cityId) !== String(city._id)) {
          throw assignmentError(
            "City transfer is not permitted.", 409
          );
        }

        if (!matchesCityAddress(branch.address, city)) {
          throw assignmentError(
            "Branch address does not match city.", 409
          );
        }

        if (branch.branchType === "PARTNER" &&
            branch.franchiseId) {

          const office = await Branch.findById(
            branch.franchiseId
          ).session(session).lean();

          if (!isManagingBranch(office) ||
              String(office.cityId) !== String(city._id) ||
              !matchesCityAddress(office.address, city)) {

            throw assignmentError(
              "Assign a valid managing branch first.", 409
            );
          }
        }

        if (isManagingBranch(branch)) {
          const partners = await Branch.find({
            branchType: "PARTNER",
            franchiseId: branch._id
          }).session(session).lean();

          const conflict = partners.some(partner =>
            !matchesCityAddress(partner.address, city) ||
            (partner.cityId &&
              String(partner.cityId) !== String(city._id))
          );

          if (conflict) {
            throw assignmentError(
              "Linked partner city conflict.", 409
            );
          }
        }

        if (branch.cityId) {
          return {
            changed: false,
            branchId,
            cityId
          };
        }

        const update = await Branch.updateOne({
          _id: branchId,
          cityId: null
        }, {
          $set: { cityId }
        }, {
          session,
          runValidators: true
        });

        if (update.modifiedCount !== 1) {
          throw assignmentError(
            "Assignment changed. Refresh and retry.", 409
          );
        }

        await recordSecurityEvent({
          actorId: req.user.userId,
          actorRole: "superadmin",
          event: "BRANCH_CITY_ASSIGNED",
          outcome: "SUCCESS",
          severity: "INFO",
          targetId: branchId
        }, req, session);

        return {
          changed: true,
          branchId,
          cityId
        };
      }
    );

    return res.json({
      success: true,
      ...result
    });

  } catch (error) {
    return res.status(error.assignmentStatus || 503).json({
      success: false,
      message: error.assignmentStatus
        ? error.message
        : "Unable to assign branch to city."
    });
  }
});


// CITY_ACTIVATION_V1

const AdminSession = require("../models/AdminSession");

async function revokeManagerSessions(userId,session){
  await AdminSession.updateMany({
    userId,
    revokedAt:null
  },{
    $set:{revokedAt:new Date()}
  },{session});
}

async function cityAudit(req,event,targetId,session){
  await recordSecurityEvent({
    actorId:req.user.userId,
    actorRole:"superadmin",
    event,
    outcome:"SUCCESS",
    severity:event.endsWith("SUSPENDED")
      ?"WARNING":"INFO",
    targetId
  },req,session);
}

function statusError(res,error){
  return res.status(error.assignmentStatus||503).json({
    success:false,
    message:error.assignmentStatus
      ?error.message
      :"Unable to update management status."
  });
}

router.patch("/:id/status",async(req,res)=>{
  try{
    const cityId=req.params.id;
    const status=req.body?.status;

    if(!validId(cityId)||
       !["ACTIVE","SUSPENDED"].includes(status)){
      throw assignmentError("Invalid city or status.",400);
    }

    const result=await mongoose.connection.transaction(
      async session=>{
        const city=await City.findById(cityId)
          .session(session);

        if(!city){
          throw assignmentError("City not found.",404);
        }

        if(city.status===status){
          return {changed:false,cityId,status};
        }

        await City.updateOne(
          {_id:cityId},
          {$set:{status}},
          {session,runValidators:true}
        );

        if(status==="SUSPENDED"){
          const members=await CityMembership.find({
            cityId
          }).session(session).lean();

          await CityMembership.updateMany(
            {cityId,status:"ACTIVE"},
            {$set:{status:"SUSPENDED"}},
            {session,runValidators:true}
          );

          for(const member of members){
            await revokeManagerSessions(
              member.userId,session
            );
          }
        }

        await cityAudit(
          req,
          status==="ACTIVE"
            ?"CITY_ACTIVATED":"CITY_SUSPENDED",
          cityId,session
        );

        return {changed:true,cityId,status};
      }
    );

    return res.json({success:true,...result});

  }catch(error){
    return statusError(res,error);
  }
});

router.patch(
  "/:id/managers/:membershipId/status",
  async(req,res)=>{
    try{
      const cityId=req.params.id;
      const membershipId=req.params.membershipId;
      const status=req.body?.status;

      if(!validId(cityId)||
         !validId(membershipId)||
         !["ACTIVE","SUSPENDED"].includes(status)){
        throw assignmentError(
          "Invalid manager or status.",400
        );
      }

      const result=await mongoose.connection.transaction(
        async session=>{
          const city=await City.findById(cityId)
            .session(session);

          if(!city){
            throw assignmentError("City not found.",404);
          }

          const member=await CityMembership.findOne({
            _id:membershipId,
            cityId,
            role:"OPERATIONS_MANAGER"
          }).session(session);

          if(!member){
            throw assignmentError(
              "Manager membership not found.",404
            );
          }

          if(status==="ACTIVE"){
            if(city.status!=="ACTIVE"){
              throw assignmentError(
                "Activate the city first.",409
              );
            }

            // Write the city document to serialize activation
            // against concurrent city suspension.
            await City.updateOne(
              {_id:cityId,status:"ACTIVE"},
              {$currentDate:{updatedAt:true}},
              {session,timestamps:false}
            );

            const account=await User.findOne({
              _id:member.userId,
              role:"admin",
              isActive:true,
              staffAccessMode:"CITY_MANAGED",
              adminTotp:{$type:"string",$ne:""}
            }).session(session).select("_id");

            if(!account){
              throw assignmentError(
                "Manager account is not eligible.",409
              );
            }
          }

          if(member.status===status){
            return {changed:false,membershipId,status};
          }

          await CityMembership.updateOne(
            {_id:membershipId,cityId},
            {$set:{status}},
            {session,runValidators:true}
          );

          await revokeManagerSessions(
            member.userId,session
          );

          await cityAudit(
            req,
            status==="ACTIVE"
              ?"CITY_MANAGER_ACTIVATED"
              :"CITY_MANAGER_SUSPENDED",
            membershipId,session
          );

          return {changed:true,membershipId,status};
        }
      );

      return res.json({success:true,...result});

    }catch(error){
      return statusError(res,error);
    }
  }
);

module.exports = router;
