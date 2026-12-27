module.exports=function accepting(branch,now=new Date()){
  if(branch?.branchType!=="PARTNER")return true;
  if(branch.vendorStatus&&branch.vendorStatus!=="Active")return false;
  if(branch.vendorExpiry&&new Date(branch.vendorExpiry)<=now)return false;
  const schedule=branch.vendorSchedule;
  if(!schedule)return true;
  if(schedule.closed||!schedule.accept)return false;
  const local=new Date(now.getTime()+330*60000);
  const time=local.toISOString().slice(11,16);
  const {open,close,holidays}=schedule;
  if(holidays.includes(local.getUTCDay()))return false;
  return open===close|| (open<close?time>=open&&time<close:time>=open||time<close);
};
