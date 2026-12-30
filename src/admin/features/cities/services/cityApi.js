
import API from "../../../../services/api";
import {getToken} from "../../../../utils/auth";

export async function cityRequest(path="",method="GET",body){
  const token=getToken();

  if(!token){
    throw Object.assign(Error("Session expired."),{status:401});
  }

  const response=await fetch(
    API+"/api/super-admin/cities"+path,{
      method,
      cache:"no-store",
      signal:AbortSignal.timeout(15000),
      headers:{
        Authorization:"Bearer "+token,
        "Content-Type":"application/json"
      },
      ...(body!==undefined&&{body:JSON.stringify(body)})
    }
  );

  const data=await response.json();

  if(getToken()!==token){
    throw Error("Session changed.");
  }

  if(!response.ok||data.success!==true){
    throw Object.assign(
      Error(data.message||"Request failed."),
      {status:response.status}
    );
  }

  return data;
}
