const mongoose = require("mongoose");

const money = {
  type: Number,
  required: true,
  min: 0,
  validate: Number.isSafeInteger
};

const lineSchema = new mongoose.Schema({
  accountId: {
    type: mongoose.Schema.Types.ObjectId,
    ref: "FinanceAccount",
    required: true
  },
  debitPaise: money,
  creditPaise: money
}, {
  _id: false,
  versionKey: false,
  strict: "throw"
});

const allocationSchema = new mongoose.Schema({
 contributorId:{type:mongoose.Schema.Types.ObjectId,required:true},
 paise:{type:Number,required:true,min:1,validate:Number.isSafeInteger}
},{_id:false,versionKey:false,strict:"throw"});
const schema = new mongoose.Schema({
  reference: {
    type: String,
    required: true,
    unique: true,
    immutable: true,
    maxlength: 180
  },
  source: {
    type: String,
    required: true,
    enum: [
      "ORDER",
      "PAYMENT",
      "PURCHASE",
      "PURCHASE_RETURN",
      "ORDER_COGS",
      "SUPPLIER_PAYMENT",
      "EXPENSE",
      "REFUND",
      "SETTLEMENT",
      "REVERSAL",
      "CAPITAL_IN",
      "CAPITAL_OUT",
      "MANUAL_INCOME",
      "FUNDS_TRANSFER",
      "OPENING_BALANCE",
      "GENERAL_JOURNAL"
    ],
    immutable: true
  },
  description: {
    type: String,
    required: true,
    maxlength: 300,
    immutable: true
  },
  postingDate: {
    type: Date,
    required: true,
    immutable: true
  },
  companyId: { type: mongoose.Schema.Types.ObjectId, immutable: true },
  voucherType: {
    type: String,
    enum: ["REC", "PAY", "CON", "JRN", "REV"],
    immutable: true
  },
  financialYear: {
    type: String,
    match: /^\d{4}-\d{2}$/,
    immutable: true
  },
  voucherSequence: {
    type: Number,
    min: 1,
    validate: Number.isSafeInteger,
    immutable: true
  },
  voucherNumber: {
    type: String,
    maxlength: 50,
    immutable: true
  },
  requestKey: {
    type: String,
    match: /^[a-f0-9]{8}-[a-f0-9]{4}-4[a-f0-9]{3}-[89ab][a-f0-9]{3}-[a-f0-9]{12}$/,
    immutable: true
  },
  requestFingerprint: {
    type: String,
    match: /^[a-f0-9]{64}$/,
    immutable: true,
    select: false
  },
  externalReference: {
    type: String,
    maxlength: 100,
    immutable: true
  },
  contributorId: { type: mongoose.Schema.Types.ObjectId, immutable: true },
  capitalAccountId:{type:mongoose.Schema.Types.ObjectId,immutable:true},
  capitalAllocations:{type:[allocationSchema],default:undefined,immutable:true},
  hasProof: { type: Boolean, immutable: true },
  cityId: {
    type: mongoose.Schema.Types.ObjectId,
    ref: "City",
    immutable: true
  },
  branchId: {
    type: mongoose.Schema.Types.ObjectId,
    ref: "Branch",
    immutable: true
  },
  postedBy: {
    type: mongoose.Schema.Types.ObjectId,
    ref: "User",
    required: true,
    immutable: true
  },
  lines: {
    type: [lineSchema],
    required: true,
    immutable: true
  },
  reversalOf: {
    type: mongoose.Schema.Types.ObjectId,
    ref: "FinanceJournal",
    immutable: true
  }
}, {
  timestamps: true,
  strict: "throw"
});

schema.index(
  {companyId:1,voucherNumber:1},
  {
    name:"company_voucher_unique",
    unique:true,
    partialFilterExpression:{
      companyId:{$type:"objectId"},
      voucherNumber:{$type:"string"}
    }
  }
);

schema.index(
  {companyId:1,requestKey:1},
  {
    name:"company_request_unique",
    unique:true,
    partialFilterExpression:{
      companyId:{$type:"objectId"},
      requestKey:{$type:"string"}
    }
  }
);

schema.index({postingDate:1});
schema.index({companyId:1,postingDate:-1,_id:-1});
schema.index({cityId:1,postingDate:1});
schema.index({branchId:1,postingDate:1});
schema.index(
  {reversalOf:1},
  {unique:true,sparse:true}
);

schema.pre("validate",function(){
  const hasKey = this.requestKey !== undefined;
  const hasFingerprint = this.requestFingerprint !== undefined;

  if (hasKey !== hasFingerprint ||
      (hasKey && !this.companyId)) {
    throw Error("Incomplete transaction request identity.");
  }

  if(this.source==="ORDER_COGS"&&(!this.companyId||!this.branchId||this.voucherType!=="JRN"||this.hasProof!==false||this.contributorId||this.reversalOf||this.lines.length!==2||new Set(this.lines.map(l=>String(l.accountId))).size!==2))throw Error("Invalid protected delivery cost journal.");

  if(this.source==="PURCHASE_RETURN"&&(!this.companyId||!this.branchId||this.voucherType!=="JRN"||this.hasProof!==true||this.contributorId||this.reversalOf||this.lines.length!==2||new Set(this.lines.map(l=>String(l.accountId))).size!==2))throw Error("Invalid protected purchase return journal.");

  if(this.source==="SUPPLIER_PAYMENT"&&(!this.companyId||this.voucherType!=="PAY"||this.hasProof!==true||this.contributorId||
      this.reversalOf||this.branchId||this.lines.length!==2||new Set(this.lines.map(l=>String(l.accountId))).size!==2)){
    throw Error("Invalid protected supplier payment journal.");
  }

  if(this.source==="GENERAL_JOURNAL" && (!this.companyId || !hasKey || this.voucherType!=="JRN" ||
      this.contributorId || this.reversalOf || this.lines.length>20 ||
      new Set(this.lines.map(l=>String(l.accountId))).size!==this.lines.length)){
    throw Error("Invalid general journal identity or lines.");
  }

  if(this.source==="OPENING_BALANCE" && hasKey &&
     (!this.companyId || this.voucherType!=="JRN" || this.hasProof!==true ||
      this.reversalOf || this.lines.length>20 || new Set(this.lines.map(l=>String(l.accountId))).size!==this.lines.length)){
    throw Error("Invalid protected opening balance identity or lines.");
  }

  if(this.capitalAllocations!==undefined||this.capitalAccountId!==undefined){
    const list=this.capitalAllocations;
    if(!this.companyId||!this.capitalAccountId||this.contributorId||!Array.isArray(list)||list.length<1||list.length>100||
       !["OPENING_BALANCE","REVERSAL"].includes(this.source)||
       (this.source==="OPENING_BALANCE"&&(!hasKey||!this.hasProof||this.reversalOf))||
       (this.source==="REVERSAL"&&!this.reversalOf)||
       new Set(list.map(a=>String(a.contributorId))).size!==list.length||
       list.some(a=>!a.contributorId||!Number.isSafeInteger(a.paise)||a.paise<=0)){
      throw Error("Invalid opening capital allocations.");
    }
    const capital=this.lines.filter(l=>String(l.accountId)===String(this.capitalAccountId));
    const amount=capital.length===1?(this.source==="REVERSAL"?capital[0].debitPaise:capital[0].creditPaise):0;
    if(!Number.isSafeInteger(amount)||amount<=0||list.reduce((n,a)=>n+BigInt(a.paise),0n)!==BigInt(amount)){
      throw Error("Opening capital allocations must reconcile with capital line.");
    }
  }

  const fields = [
    this.voucherType,
    this.financialYear,
    this.voucherSequence,
    this.voucherNumber
  ];

  if(fields.some(v => v !== undefined)){
    if(!this.companyId ||
       fields.some(v => v === undefined || v === null)){
      throw Error("Incomplete voucher details.");
    }

    const expected =
      this.voucherType + "/" +
      this.financialYear + "/" +
      String(this.voucherSequence).padStart(6,"0");

    if(this.voucherNumber !== expected){
      throw Error("Invalid voucher number.");
    }
  }

  if(this.lines.length < 2 || this.lines.length > 100){
    throw new Error("Invalid journal line count.");
  }

  let debit = 0;
  let credit = 0;

  for(const line of this.lines){
    const d = line.debitPaise;
    const c = line.creditPaise;

    if(!Number.isSafeInteger(d) ||
       !Number.isSafeInteger(c) ||
       d < 0 || c < 0 ||
       (d > 0) === (c > 0)){
      throw new Error("Invalid journal amount.");
    }

    debit += d;
    credit += c;
  }

  if(!Number.isSafeInteger(debit) ||
     !Number.isSafeInteger(credit) ||
     debit !== credit ||
     debit <= 0){
    throw new Error("Journal must balance.");
  }
});

schema.pre("save",function(){
  if(!this.isNew){
    throw new Error("Posted journal cannot be edited.");
  }
});

for(const operation of [
  "updateOne",
  "updateMany",
  "findOneAndUpdate",
  "replaceOne",
  "findOneAndReplace",
  "deleteOne",
  "deleteMany",
  "findOneAndDelete"
]){
  schema.pre(operation,{
    query:true,
    document:false
  },function(){
    throw new Error(
      "Posted journal cannot be modified or deleted."
    );
  });
}

schema.pre("deleteOne",{
  document:true,
  query:false
},function(){
  throw new Error("Posted journal cannot be deleted.");
});

module.exports =
  mongoose.models.FinanceJournal ||
  mongoose.model("FinanceJournal",schema);
