const mongoose=require('mongoose');
const {Schema}=mongoose;
const schema=new Schema({
    tokenHash:{type:String,required:true,unique:true,immutable:true},
    user:{type:Schema.Types.ObjectId,ref:'User',required:true,immutable:true},
    version:{type:Number,required:true,default:0},
    expiresAt:{type:Date,required:true}
},{timestamps:true});
schema.index({expiresAt:1},{expireAfterSeconds:0});
schema.index({user:1,createdAt:-1});
module.exports=mongoose.model('Session',schema);
