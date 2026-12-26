import { createContext, useContext } from "react";
import { sessionSchema } from "./types/camera";

const API_VERSION = 1;
const versionHelp =
  "This dashboard needs ZoneSight API v" +
  API_VERSION +
  ". Check the server address or use a matching dashboard and API.";

export function readSession(data: unknown) {
  if (
    !data ||
    typeof data !== "object" ||
    !("api_version" in data) ||
    data.api_version !== API_VERSION
  ) {
    throw new ApiError(409, versionHelp);
  }
  return sessionSchema.parse(data);
}

export function apiUrl(
  path: string,
  base = import.meta.env.VITE_API_BASE_URL || "http://localhost:8000",
  camera?: string,
) {
  const url = new URL(base, window.location.origin);
  const [pathname, query] = path.split("?");
  url.pathname = url.pathname.replace(/\/$/, "") + pathname;
  url.search = query ?? "";
  if (camera) url.searchParams.set("camera", camera);
  return url;
}

export function socketUrl(url: URL) {
  const ws = new URL(url);
  ws.protocol = url.protocol === "https:" ? "wss:" : "ws:";
  return ws;
}

export class ApiError extends Error {
  status: number;
  constructor(status: number, message: string) {
    super(message);
    this.status = status;
  }
}
export function createClient(
  base?: string,
  camera?: string,
  expired?: () => void,
) {
  const url = (path: string) => apiUrl(path, base, camera);
  async function request(path: string, options: RequestInit = {}) {
    const res = await fetch(url(path), {
      credentials: "include",
      cache: "no-store",
      redirect: "error",
      ...options,
    });
    if (!res.ok) {
      if (path === "/session" && [404, 405].includes(res.status))
        throw new ApiError(res.status, versionHelp);
      if (res.status === 401 && path !== "/session") expired?.();
      const body = await res.json().catch(() => null);
      const reason =
        typeof body?.detail === "string" ? body.detail : body?.detail?.[0]?.msg;
      throw new ApiError(
        res.status,
        reason || `Request failed (${res.status}).`,
      );
    }
    return res;
  }
  return { apiUrl: url, request, expired };
}
export const ApiContext = createContext(createClient());
export const useApi = () => useContext(ApiContext);

export function serverAddress(input: string) {
  const url = new URL(input);
  if (
    url.protocol !== "https:" ||
    url.username ||
    url.password ||
    url.search ||
    url.hash
  )
    throw Error("Invalid server address");
  return url.href.replace(/\/$/, "");
}
export function errorMessage(err: unknown) {
  return err instanceof ApiError
    ? err.message
    : "Could not reach ZoneSight or read its response. Try again.";
}
