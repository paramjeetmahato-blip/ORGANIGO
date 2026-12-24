import API_BASE_URL from "../../../../services/api";
import { getToken, getUser } from "../../../../utils/auth";

const RULES = {
  image: {
    maxBytes: 5 * 1024 * 1024,
    formats: ["image/jpeg", "image/png", "image/webp"]
  },
  video: {
    maxBytes: 50 * 1024 * 1024,
    formats: ["video/mp4", "video/webm"]
  }
};

export async function uploadWebsiteMedia(
  file,
  type,
  onProgress = () => {}
) {
  const rule = RULES[type];

  if (!file || !rule) {
    throw new Error("Select a valid media file.");
  }

  if (!rule.formats.includes(file.type)) {
    throw new Error("Unsupported file format.");
  }

  if (!file.size || file.size > rule.maxBytes) {
    throw new Error(
      "Maximum file size is " +
      rule.maxBytes / 1024 / 1024 + " MB."
    );
  }

  const token = getToken();

  if (!token || getUser()?.role !== "superadmin") {
    throw new Error("Super Admin login required.");
  }

  const response = await fetch(
    API_BASE_URL + "/api/website-content/admin/media/signature",
    {
      method: "POST",
      cache: "no-store",
      signal: AbortSignal.timeout(20000),
      headers: {
        Authorization: "Bearer " + token,
        "Content-Type": "application/json"
      },
      body: JSON.stringify({ type })
    }
  );

  const data = await response.json();

  if (!response.ok || !data.success) {
    throw new Error(
      data.message || "Upload authorization failed."
    );
  }

  if (getToken() !== token) {
    throw new Error("Session changed.");
  }

  const form = new FormData();

  form.append("file", file);
  form.append("api_key", data.apiKey);
  form.append("signature", data.signature);

  for (const [key, value] of Object.entries(data.params)) {
    form.append(key, String(value));
  }

  const endpoint =
    "https://api.cloudinary.com/v1_1/" +
    encodeURIComponent(data.cloudName) +
    "/" + type + "/upload";

  return new Promise((resolve, reject) => {
    const xhr = new XMLHttpRequest();

    xhr.open("POST", endpoint);
    xhr.timeout = 300000;

    xhr.upload.onprogress = event => {
      if (event.lengthComputable) {
        onProgress(Math.min(
          99,
          Math.round(event.loaded / event.total * 100)
        ));
      }
    };

    xhr.onload = () => {
      try {
        const result = JSON.parse(xhr.responseText);

        if (
          xhr.status < 200 ||
          xhr.status >= 300 ||
          !result.secure_url
        ) {
          throw new Error("Cloudinary rejected the upload.");
        }

        if (getToken() !== token) {
          throw new Error("Session changed.");
        }

        const url = new URL(result.secure_url);

        if (
          url.protocol !== "https:" ||
          url.hostname !== "res.cloudinary.com" ||
          url.port ||
          url.username ||
          url.password ||
          !url.pathname.startsWith(
            "/" + data.cloudName + "/" + type + "/upload/"
          ) ||
          result.resource_type !== type ||
          result.public_id !== data.params.public_id
        ) {
          throw new Error("Invalid uploaded media response.");
        }

        onProgress(100);
        resolve(url.href);

      } catch (error) {
        reject(error);
      }
    };

    xhr.onerror = () =>
      reject(new Error("Upload connection failed."));

    xhr.ontimeout = () =>
      reject(new Error("Upload timed out."));

    xhr.onabort = () =>
      reject(new Error("Upload cancelled."));

    xhr.send(form);
  });
}
