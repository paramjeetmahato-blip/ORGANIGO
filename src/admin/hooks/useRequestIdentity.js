import { useState } from "react";

export function useRequestIdentity(parameters) {
  const signature = JSON.stringify(parameters);

  const [request, setRequest] = useState(() => ({
    signature,
    identity: {}
  }));

  if (request.signature !== signature) {
    const next = {
      signature,
      identity: {}
    };

    setRequest(next);

    return next.identity;
  }

  return request.identity;
}
