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
      "EXPENSE",
      "REFUND",
      "SETTLEMENT",
      "REVERSAL",
      "OPENING_BALANCE"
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

schema.index({postingDate:1});
schema.index({cityId:1,postingDate:1});
schema.index({branchId:1,postingDate:1});
schema.index(
  {reversalOf:1},
  {unique:true,sparse:true}
);

schema.pre("validate",function(){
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
