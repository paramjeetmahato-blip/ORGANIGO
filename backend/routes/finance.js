const router = require("express").Router();
const mongoose = require("mongoose");

const Account = require("../models/FinanceAccount");
const Journal = require("../models/FinanceJournal");
const chart = require("../config/chartOfAccounts");

const {
  protect,
  authorize
} = require("../middleware/auth");

const {
  initializeAccounts,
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

function unavailable(res){
  return res.status(503).json({
    success:false,
    message:"Financial records temporarily unavailable."
  });
}

router.get("/accounts",async(req,res)=>{
  try{
    const accounts = await Account.find()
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
      accounts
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

    const journals = await Journal.find()
      .sort({postingDate:-1,_id:-1})
      .skip((page-1)*limit)
      .limit(limit+1)
      .lean();

    res.json({
      success:true,
      page,
      hasMore:journals.length>limit,
      journals:journals.slice(0,limit)
    });
  }catch{
    unavailable(res);
  }
});

router.get("/trial-balance",async(req,res)=>{
  try{
    await assertIndexes();

    const result =
      await mongoose.connection.transaction(
        async session=>{
          const accounts = await Account.find()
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

module.exports=router;
