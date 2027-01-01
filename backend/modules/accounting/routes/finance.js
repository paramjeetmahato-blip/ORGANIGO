const router = require("express").Router();
const mongoose = require("mongoose");

const Account = require("../models/FinanceAccount");
const Journal = require("../models/FinanceJournal");
const chart = require("../config/chartOfAccounts");
const {scope:ledgerScope,groups:ledgerGroups}=require("../services/financeLedgers");
const generalJournal=require("../services/generalJournal");
const openingBalance=require("../services/openingBalance");

const {
  protect,
  authorize
} = require("../../../middleware/auth");

const {
  initializeAccounts,
  assertOwner,
  assertIndexes
} = require("../services/financeJournal");

router.use((req,res,next)=>{
  res.set("Cache-Control","no-store");
  next();
});

router.use(protect,authorize("superadmin"));

router.use((req,res,next)=>{
  if(req.user.portal !== "super-admin"){
    return res.status(403).json({
      success:false,
      message:"Invalid financial portal."
    });
  }
  next();
});

router.use("/company", require("./companyFinance"));

function unavailable(res){
  return res.status(503).json({
    success:false,
    message:"Financial records temporarily unavailable."
  });
}

async function resolveCompany(actorId, session = null) {
  await assertOwner(actorId, session);

  const db = mongoose.connection.db;

  const settings = await db.collection("companysettings").findOne(
    { _id: "platform-company" },
    { session, projection: { organizationId: 1 } }
  );

  const companyId = settings?.organizationId;

  if (!(companyId instanceof mongoose.Types.ObjectId)) {
    return null;
  }

  const company = await db.collection("organizations").findOne(
    { _id: companyId },
    { session, projection: { _id: 1 } }
  );

  return company?._id || null;
}

router.get("/accounts",async(req,res)=>{
  try{
    const companyId=await resolveCompany(req.user.userId);
    const accounts = await Account.find(ledgerScope(companyId))
      .select("-nameKey -createdBy")
      .sort({code:1})
      .limit(1000)
      .lean();

    const configured = chart.every(
      ([code,name,type]) =>
        accounts.some(a =>
          a.code === code && a.type === type
        )
    );

    res.json({
      success:true,
      configured,
      ledgerGroups,
      accounts:accounts.map(a=>({...a,generalJournalAllowed:generalJournal.permittedAccount(a,companyId,chart),openingBalanceAllowed:openingBalance.permittedAccount(a,companyId,chart)}))
    });
  }catch{
    unavailable(res);
  }
});

router.post("/initialize",async(req,res)=>{
  try{
    const result = await initializeAccounts(
      req.user.userId
    );

    res.json(result);
  }catch{
    unavailable(res);
  }
});

router.get("/journals",async(req,res)=>{
  try{
    const raw = req.query.page ?? "1";

    if(typeof raw !== "string" ||
       !/^[1-9][0-9]{0,3}$/.test(raw)){
      return res.status(400).json({
        success:false,
        message:"Invalid page."
      });
    }

    const page = Number(raw);
    const limit = 25;

    const companyId = await resolveCompany(req.user.userId);

    if (!companyId) {
      return res.status(409).json({
        success: false,
        message: "Create My Company first."
      });
    }

    const filter = { companyId };
    if(req.query.contributor !== undefined){
      const id = req.query.contributor;
      if(typeof id!=="string" || !/^[a-f0-9]{24}$/.test(id)){
        return res.status(400).json({success:false,message:"Invalid contributor."});
      }
      const contributorId=new mongoose.Types.ObjectId(id);
      filter.$and=[{$or:[{contributorId},{"capitalAllocations.contributorId":contributorId}]}];
    }

    const invalid = message =>
      res.status(400).json({
        success: false,
        message
      });

    const type = req.query.voucherType;
    const fy = req.query.financialYear;
    const search = req.query.search;

    if (type !== undefined) {
      if (
        typeof type !== "string" ||
        !["REC","PAY","CON","JRN","REV","LEGACY"]
          .includes(type)
      ) {
        return invalid("Invalid voucher type.");
      }

      if (type === "LEGACY") {
        filter.voucherNumber = { $exists: false };
      } else {
        filter.voucherType = type;
      }
    }

    if (fy !== undefined) {
      if (
        typeof fy !== "string" ||
        !/^\d{4}-\d{2}$/.test(fy)
      ) {
        return invalid("Invalid financial year.");
      }

      const start = Number(fy.slice(0,4));

      if (
        start < 1900 ||
        start > 9998 ||
        String(start + 1).slice(-2) !== fy.slice(5)
      ) {
        return invalid("Invalid financial year.");
      }

      filter.postingDate = {
        $gte: new Date(
          start + "-04-01T00:00:00+05:30"
        ),
        $lt: new Date(
          (start + 1) + "-04-01T00:00:00+05:30"
        )
      };
    }

    if (search !== undefined) {
      if (
        typeof search !== "string" ||
        search.length > 100 ||
        !/^[A-Za-z0-9 ._/-]+$/.test(search) ||
        !search.trim()
      ) {
        return invalid("Invalid voucher search.");
      }

      const escaped = Array.from(search.trim())
        .map(c =>
          ".*+?^$${}()|[]\\".includes(c)
            ? "\\" + c
            : c
        ).join("");

      const pattern = new RegExp(escaped, "i");

      filter.$or = [
        { voucherNumber: pattern },
        { reference: pattern },
        { description: pattern },
        { externalReference: pattern }
      ];
    }

    const journals = await Journal.find(filter)
      .select("-requestKey -requestFingerprint")
      .sort({postingDate:-1,_id:-1})
      .skip((page-1)*limit)
      .limit(limit+1)
      .lean();

    const reversals = await Journal.find({
      companyId,
      reversalOf: {$in:journals.map(row=>row._id)}
    }).select("reversalOf reference").lean();
    const reversed = new Map(reversals.map(row=>[String(row.reversalOf),row.reference]));

    res.json({
      success:true,
      page,
      hasMore:journals.length>limit,
      journals:journals.slice(0,limit).map(row=>({...row,reversedBy:reversed.get(String(row._id))}))
    });
  }catch{
    unavailable(res);
  }
});

router.get("/books/:kind/export", async (req, res) => {
  try {
    const { parseQuery, buildBook } =
      require("../services/financeBooks");

    if (Object.hasOwn(req.query, "page")) {
      return res.status(400).json({
        success: false,
        message: "Export does not accept page filters."
      });
    }

    const options = parseQuery(req.params.kind, req.query);

    await assertIndexes();

    const result = await mongoose.connection.transaction(
      async session => {
        const companyId = await resolveCompany(
          req.user.userId, session
        );

        if (!companyId) {
          const error = new Error("Create My Company first.");
          error.clientStatus = 409;
          throw error;
        }

        const report = await buildBook(
          companyId,
          { ...options, page: 1, limit: 5000 },
          session
        );

        if (report.hasMore) {
          const error = new Error(
            "Export exceeds 5000 vouchers. Select a shorter period."
          );
          error.clientStatus = 422;
          throw error;
        }

        const company = await mongoose.connection.db
          .collection("organizations")
          .findOne(
            { _id: companyId },
            { session, projection: { businessName: 1, legalName: 1 } }
          );

        const companyName =
          company?.legalName?.trim() ||
          company?.businessName?.trim();

        if (!companyName) {
          const error = new Error(
            "Company profile name is unavailable."
          );
          error.clientStatus = 409;
          throw error;
        }

        return {
          ...report,
          companyId: String(companyId),
          companyName,
          exportedAt: new Date().toISOString(),
          period: {
            from: req.query.from,
            to: req.query.to,
            timezone: "Asia/Kolkata"
          },
          complete: true,
          rowCount: report.rows.length
        };
      },
      { readConcern: { level: "snapshot" } }
    );

    res.json(result);
  } catch (error) {
    if ([400, 409, 422].includes(error.clientStatus)) {
      return res.status(error.clientStatus).json({
        success: false,
        message: error.message
      });
    }

    unavailable(res);
  }
});

router.get("/books/:kind", async (req, res) => {
  try {
    const { parseQuery, buildBook } =
      require("../services/financeBooks");

    const options = parseQuery(req.params.kind, req.query);

    await assertIndexes();

    const result = await mongoose.connection.transaction(
      async session => {
        const companyId = await resolveCompany(
          req.user.userId, session
        );

        if (!companyId) {
          const error = new Error("Create My Company first.");
          error.clientStatus = 409;
          throw error;
        }

        return buildBook(companyId, options, session);
      },
      { readConcern: { level: "snapshot" } }
    );

    res.json(result);
  } catch (error) {
    if ([400, 409].includes(error.clientStatus)) {
      return res.status(error.clientStatus).json({
        success: false,
        message: error.message
      });
    }

    unavailable(res);
  }
});

router.get("/trial-balance",async(req,res)=>{
  try{
    await assertIndexes();

    const result =
      await mongoose.connection.transaction(
        async session=>{
          const companyId = await resolveCompany(
            req.user.userId, session
          );

          if (!companyId) {
            return {
              configured: false,
              companyRequired: true
            };
          }

          const accounts = await Account.find(ledgerScope(companyId))
            .session(session)
            .sort({code:1})
            .lean();

          if(!chart.every(([code,name,type]) =>
            accounts.some(a =>
              a.code===code && a.type===type
            )
          )){
            return {configured:false};
          }

          const totals = await Journal.aggregate([
            {$match:{companyId}},
            {$unwind:"$lines"},
            {$group:{
              _id:"$lines.accountId",
              debitPaise:{
                $sum:{$toDecimal:"$lines.debitPaise"}
              },
              creditPaise:{
                $sum:{$toDecimal:"$lines.creditPaise"}
              }
            }}
          ]).session(session);

          const map = new Map(
            totals.map(t=>[String(t._id),t])
          );

          const accountIds = new Set(
            accounts.map(a=>String(a._id))
          );

          if(totals.some(t=>
            !accountIds.has(String(t._id))
          )){
            throw new Error("Orphan journal account.");
          }

          let debit=0n;
          let credit=0n;
          let assets=0n;
          let liabilities=0n;
          let equity=0n;
          let revenue=0n;
          let expenses=0n;
          let closingDebit=0n;
          let closingCredit=0n;

          const rows=accounts.map(a=>{
            const total=map.get(String(a._id));

            const d=BigInt(
              total?.debitPaise.toString() || "0"
            );

            const c=BigInt(
              total?.creditPaise.toString() || "0"
            );

            debit+=d;
            credit+=c;

            const net=d-c;

            if(net>0n) closingDebit+=net;
            if(net<0n) closingCredit-=net;

            if(a.type==="ASSET") assets+=net;
            if(a.type==="LIABILITY") liabilities-=net;
            if(a.type==="EQUITY") equity-=net;
            if(a.type==="REVENUE") revenue-=net;
            if(a.type==="EXPENSE") expenses+=net;

            return {
              accountId:String(a._id),
              code:a.code,
              name:a.name,
              type:a.type,
              debitPaise:d.toString(),
              creditPaise:c.toString(),
              closingDebitPaise:
                (net>0n?net:0n).toString(),
              closingCreditPaise:
                (net<0n?-net:0n).toString()
            };
          });

          if(debit!==credit ||
             closingDebit!==closingCredit){
            throw new Error("Ledger imbalance.");
          }

          return {
            configured:true,
            balanced:true,
            rows,
            summary:{
              assetsPaise:assets.toString(),
              liabilitiesPaise:liabilities.toString(),
              equityPaise:equity.toString(),
              revenuePaise:revenue.toString(),
              expensesPaise:expenses.toString(),
              profitPaise:(revenue-expenses).toString(),
              debitPaise:debit.toString(),
              creditPaise:credit.toString(),
              closingDebitPaise:closingDebit.toString(),
              closingCreditPaise:closingCredit.toString()
            }
          };
        }
      );

    res.json({
      success:true,
      ...result,
      coverage:"POSTED_JOURNALS_ONLY"
    });

  }catch{
    unavailable(res);
  }
});

router.get("/statements", async (req,res) => {
  try {
    const {parseQuery,buildStatements}=require("../services/financeStatements");
    const options=parseQuery(req.query);
    await assertIndexes();
    const result=await mongoose.connection.transaction(async session=>{
      const companyId=await resolveCompany(req.user.userId,session);
      if(!companyId)throw Object.assign(new Error("Create My Company first."),{clientStatus:409});
      const org=await mongoose.connection.db.collection("organizations").findOne({_id:companyId},{session,projection:{legalName:1,businessName:1}});
      const companyName=org?.legalName?.trim()||org?.businessName?.trim();
      if(!companyName)throw Object.assign(new Error("Company profile name unavailable."),{clientStatus:409});
      return {...await buildStatements(companyId,options,session),companyName};
    },{readConcern:{level:"snapshot"}});
    res.json(result);
  } catch(error) {
    if([400,409,422].includes(error.clientStatus))return res.status(error.clientStatus).json({success:false,message:error.message});
    unavailable(res);
  }
});

module.exports=router;
