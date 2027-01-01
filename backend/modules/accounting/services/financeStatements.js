// Read-only statements. All monetary arithmetic is integer paise.
const DAY = 86400000;
const TYPES = new Set(["ASSET","LIABILITY","EQUITY","REVENUE","EXPENSE"]);
function invalid(message, status=400) {
  throw Object.assign(new Error(message), {clientStatus:status});
}
function day(value) {
  if (typeof value !== "string" || !/^\d{4}-\d{2}-\d{2}$/.test(value) ||
      !Number.isFinite(Date.parse(value)) || new Date(value).toISOString().slice(0,10)!==value ||
      value.slice(0,4)<"1900" || value.slice(0,4)>"9998") invalid("Invalid reporting date.");
  return new Date(value+"T00:00:00+05:30");
}
function yearStart(value) {
  const y=Number(value.slice(0,4))-(Number(value.slice(5,7))<4?1:0);
  return y+"-04-01";
}
function parseQuery(query) {
  if (Object.keys(query).some(k=>!["from","to"].includes(k))) invalid("Unexpected report filter.");
  const from=day(query.from), to=day(query.to), end=new Date(+to+DAY);
  if (+from>+to || +end-+from>366*DAY) invalid("Select a period of at most 366 days.");
  return {from,end,fyStart:day(yearStart(query.to)), period:{from:query.from,to:query.to,timezone:"Asia/Kolkata",financialYearStart:yearStart(query.to)}};
}
function exact(value) {
  const s=String(value);
  if (!/^-?\d+$/.test(s)) throw Error("Invalid journal amount.");
  return BigInt(s);
}
function mapTotals(accounts, totals) {
  const map=new Map(accounts.map(a=>[String(a._id),0n]));
  let debit=0n,credit=0n;
  for(const t of totals) {
    const id=String(t._id);
    if(!map.has(id)) throw Error("Orphan journal account.");
    const d=exact(t.debit),c=exact(t.credit);
    if(d<0n||c<0n) throw Error("Invalid journal amount.");
    map.set(id,map.get(id)+d-c);debit+=d;credit+=c;
  }
  if(debit!==credit) throw Error("Ledger imbalance.");
  return map;
}
function statements(accounts, opening, period, beforeFY, closing) {
  const groups={ASSET:[],LIABILITY:[],EQUITY:[],REVENUE:[],EXPENSE:[]};
  let assets=0n,liabilities=0n,equity=0n,revenue=0n,expense=0n,prior=0n,current=0n,cogs=0n,cashOpen=0n,cashClose=0n;
  for(const a of accounts) {
    if(!TYPES.has(a.type)) throw Error("Unknown account classification.");
    const id=String(a._id), close=closing.get(id), movement=period.get(id), prev=beforeFY.get(id);
    const sign=["ASSET","EXPENSE"].includes(a.type)?1n:-1n;
    const value=(["REVENUE","EXPENSE"].includes(a.type)?movement:close)*sign;
    groups[a.type].push({code:a.code,name:a.name,amountPaise:String(value)});
    if(a.type==="ASSET") assets+=close;
    if(a.type==="LIABILITY") liabilities-=close;
    if(a.type==="EQUITY") equity-=close;
    if(a.type==="REVENUE") revenue-=movement;
    if(a.type==="EXPENSE") expense+=movement;
    if(a.code==="5000") cogs+=movement;
    if(["REVENUE","EXPENSE"].includes(a.type)){prior-=prev;current-=close-prev;}
    if(["1000","1010"].includes(a.code)){cashOpen+=opening.get(id);cashClose+=close;}
  }
  const totalEquity=equity+prior+current;
  if(assets!==liabilities+totalEquity) throw Error("Balance sheet mismatch.");
  return {groups,balanceSheet:{assetsPaise:String(assets),liabilitiesPaise:String(liabilities),postedEquityPaise:String(equity),priorUnclosedEarningsPaise:String(prior),currentFYProfitPaise:String(current),totalEquityPaise:String(totalEquity),liabilitiesAndEquityPaise:String(liabilities+totalEquity)},
    profitLoss:{revenuePaise:String(revenue),costOfGoodsSoldPaise:String(cogs),grossProfitPaise:String(revenue-cogs),otherExpensesPaise:String(expense-cogs),netProfitPaise:String(revenue-expense)},
    cashOpening:cashOpen,cashClosing:cashClose};
}
function cashFlows(accounts,journals,originalSources,opening,closing) {
  const codes=new Map(accounts.map(a=>[String(a._id),a.code]));
  const sums={operating:0n,investing:0n,financing:0n,openingAdjustments:0n,unclassified:0n};
  const unresolved=[];
  for(const j of journals){
    let cash=0n,debit=0n,credit=0n;
    for(const l of j.lines){
      const code=codes.get(String(l.accountId));
      if(!code) throw Error("Orphan journal account.");
      const d=exact(l.debitPaise),c=exact(l.creditPaise);
      if(d<0n||c<0n) throw Error("Invalid journal amount.");
      debit+=d;credit+=c;
      if(code==="1000"||code==="1010") cash+=d-c;
    }
    if(debit!==credit) throw Error("Ledger imbalance.");
    if(!cash) continue; // Internal transfers and non-cash journals.
    const source=j.source==="REVERSAL"?originalSources.get(String(j.reversalOf)):j.source;
    let group="unclassified";
    if(["CAPITAL_IN","CAPITAL_OUT"].includes(source)) group="financing";
    else if(["MANUAL_INCOME","EXPENSE","SUPPLIER_PAYMENT"].includes(source)) group="operating";
    else if(source==="OPENING_BALANCE") group="openingAdjustments";
    // Do not guess classifications for future automated or mixed entries.
    sums[group]+=cash;
    if(group==="unclassified") unresolved.push({reference:j.reference,amountPaise:String(cash)});
  }
  const movement=Object.values(sums).reduce((a,b)=>a+b,0n);
  if(opening+movement!==closing) throw Error("Cash flow mismatch.");
  return {...Object.fromEntries(Object.entries(sums).map(([k,v])=>[k+"Paise",String(v)])),openingPaise:String(opening),closingPaise:String(closing),netMovementPaise:String(movement),unclassifiedCount:unresolved.length,unclassifiedRows:unresolved.slice(0,100)};
}
async function buildStatements(companyId,options,session) {
  if(!companyId||!session?.inTransaction()) throw Error("Protected reporting context required.");
  const Account=require("../models/FinanceAccount"), Journal=require("../models/FinanceJournal");
  const {from,end,fyStart,period}=options;
  const accounts=await Account.find(require("./financeLedgers").scope(companyId)).select("_id code name type").sort({code:1}).session(session).lean();
  const chart=require("../config/chartOfAccounts");
  if(!chart.every(([code,,type])=>accounts.some(a=>a.code===code&&a.type===type))) invalid("Initialize accounts first.",409);
  async function totals(postingDate){
    const items=await Journal.aggregate([{$match:{companyId,postingDate}},{$unwind:"$lines"},{$group:{_id:"$lines.accountId",debit:{$sum:{$toDecimal:"$lines.debitPaise"}},credit:{$sum:{$toDecimal:"$lines.creditPaise"}}}}]).session(session).option({maxTimeMS:10000});
    return mapTotals(accounts,items);
  }
  const opening=await totals({$lt:from});
  const movement=await totals({$gte:from,$lt:end});
  const beforeFY=await totals({$lt:fyStart});
  const closing=await totals({$lt:end});
  for(const [id,n] of closing) if(n!==opening.get(id)+movement.get(id)) throw Error("Report reconciliation failed.");
  const report=statements(accounts,opening,movement,beforeFY,closing);
  const journals=await Journal.find({companyId,postingDate:{$gte:from,$lt:end}}).select("reference source reversalOf lines").sort({postingDate:1,_id:1}).limit(5001).session(session).maxTimeMS(10000).lean();
  if(journals.length>5000) invalid("Select a shorter period (maximum 5000 journals).",422);
  const reversalIds=journals.filter(j=>j.source==="REVERSAL"&&j.reversalOf).map(j=>j.reversalOf);
  const originals=await Journal.find({companyId,_id:{$in:reversalIds}}).select("_id source").session(session).maxTimeMS(10000).lean();
  const cashFlow=cashFlows(accounts,journals,new Map(originals.map(j=>[String(j._id),j.source])),report.cashOpening,report.cashClosing);
  delete report.cashOpening;delete report.cashClosing;
  return {success:true,companyId:String(companyId),coverage:"POSTED_JOURNALS_ONLY",period,...report,cashFlow};
}
module.exports={parseQuery,mapTotals,statements,cashFlows,buildStatements};
