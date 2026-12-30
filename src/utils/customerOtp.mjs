export function digits(value){
  return value.replace(/[^0-9]/g,"").slice(0,4);
}
export function customerResponse(data){
  return data?.success===true && typeof data.token==="string" &&
    data.token.split(".").length===3 && data.token.split(".").every(part=>/^[\w-]+$/.test(part)) &&
    data.user?.role==="customer" && typeof (data.user.id||data.user._id)==="string" &&
    !!(data.user.id||data.user._id).trim() &&
    (data.user.name==null || typeof data.user.name==="string") &&
    (data.user.phone==null || typeof data.user.phone==="string");
}
export function destination(from){
  const path=typeof from==="string"?from:from?.pathname;
  if(typeof path!=="string" || !/^\/(?!\/)/.test(path) || /[\\\r\n]/.test(path) ||
      /^\/(?:login|signup|admin|super-admin|store-admin|rider|franchise)(?:[/?#-]|$)/i.test(path))return "/shop";
  return typeof from==="string"?path:{pathname:path,search:from.search||"",hash:from.hash||""};
}
export async function readReply(response){
  if(response.status===429)return {message:"Too many attempts. Wait before trying again."};
  if(response.status>=500)return {message:"Sign-in service unavailable. Please try again shortly."};
  const data=await response.json().catch(()=>null);
  if(!data || typeof data!=="object" || (response.ok && data.success!==true))
    return {message:"Invalid sign-in response. Please try again."};
  if(!response.ok)return {message:typeof data.message==="string"?data.message:"Sign-in failed. Please try again."};
  return data;
}
