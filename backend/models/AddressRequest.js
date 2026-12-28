const mongoose=require("mongoose");

const schema=new mongoose.Schema({
  owner:{type:mongoose.Schema.Types.ObjectId,required:true,index:true},
  digest:{type:String,required:true,unique:true},
  expiresAt:{type:Date,required:true,expires:0},
  answer:{type:new mongoose.Schema({
    houseNo:String,floor:String,landmark:String,area:String,city:String,state:String,pincode:String,
    latitude:Number,longitude:Number
  },{_id:false}),default:undefined}
});
module.exports=mongoose.model("AddressRequest",schema);
