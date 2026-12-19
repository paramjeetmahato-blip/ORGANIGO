const mongoose = require("mongoose");
const {Schema} = mongoose;
const message = new Schema({
  sender:{type:String,enum:["customer","superadmin"],required:true},
  actor:{type:Schema.Types.ObjectId,required:true},
  text:{type:String,required:true,maxlength:600},
  at:{type:Date,default:Date.now}
});
const thread = new Schema({
  customer:{type:Schema.Types.ObjectId,required:true,unique:true},
  waiting:Boolean,
  messages:[message]
},{timestamps:true});
thread.index({waiting:-1,updatedAt:-1});
module.exports = mongoose.model("SupportThread",thread);
