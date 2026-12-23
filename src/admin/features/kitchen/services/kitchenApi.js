
import API from "../../../../services/api";
import { getToken } from "../../../../utils/auth";

export async function kitchenRequest(id, body) {
  if (!/^[a-f0-9]{24}$/i.test(id || "")) {
    throw new Error("Invalid store ID.");
  }

  const token = getToken();

  if (!token) {
    throw Object.assign(new Error("Please sign in."), {status:401});
  }

  const response = await fetch(
    API + "/api/kitchens/stores/" + encodeURIComponent(id),
    {
      method: body === undefined ? "GET" : "PUT",
      cache: "no-store",
      signal: AbortSignal.timeout(15000),
      headers: {
        Authorization: "Bearer " + token,
        "Content-Type": "application/json"
      },
      ...(body === undefined ? {} : {
        body: JSON.stringify(body)
      })
    }
  );

  const data = await response.json();

  if (getToken() !== token) {
    throw Object.assign(new Error("Session changed."), {
      status:401,
      sessionChanged:true
    });
  }

  if (!response.ok || data.success !== true) {
    throw Object.assign(
      new Error(data.message || "Kitchen request failed."),
      {status:response.status}
    );
  }

  return data;
}
