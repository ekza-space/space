// Fixed endpoints and fields only. An Ekza page never receives the session
// cookie or a device token, and cannot approve a different project or scope.
export const siteActions = ["login", "signup", "logout", "review", "approve", "recover"];
export const passwordActions = ["login", "signup", "recover"];
const failed = (status) => Object.assign(Error(), { status });

export async function account(req, res, action, body) {
  const cookies = new Map((req.headers.cookie || "").split(/; */).map(item => {
    const i = item.indexOf("=");
    return [item.slice(0, i), item.slice(i + 1)];
  }));
  async function call(path, method = "GET", data) {
    const headers = { origin: "https://hub.ekza.io", "content-type": "application/json" };
    if (req.headers.cookie && !passwordActions.includes(action)) {
      headers.cookie = [...cookies].map(([key, value]) => key + "=" + value).join("; ");
    }
    const response = await fetch("https://hub.ekza.io/api/studio/" + path, {
      method, headers, body: data && JSON.stringify(data),
      signal: AbortSignal.timeout(15000), redirect: "error",
    });
    const set = response.headers.getSetCookie();
    if (set.length) {
      res.setHeader("Set-Cookie", [...(res.getHeader("Set-Cookie") || []), ...set]);
      for (const cookie of set) {
        const [key, value] = cookie.split(";")[0].split(/=(.*)/);
        cookies.set(key, value);
      }
    }
    if (!response.ok) {
      await response.body?.cancel();
      throw failed(response.status === 429 ? 429 : response.status >= 500 ? 503 :
        ["review", "approve"].includes(action) ? 410 : action === "signup" ? 422 : 401);
    }
    return response;
  }
  if (action === "logout") { await call("session", "DELETE"); return; }
  if (action === "recover") { await call("password-recovery", "POST", { email: body.email }); return {}; }
  if (action === "signup") {
    const { requiresEmailConfirmation } = await (await call("registrations", "POST", {
      email: body.email, username: body.username, password: body.password,
    })).json();
    return { requiresEmailConfirmation: requiresEmailConfirmation === true };
  }
  const login = action === "login";
  const { user } = await (await (login
    ? call("sessions", "POST", { email: body.email, password: body.password })
    : call("session"))).json();
  if (!user?.id || !user.username) throw failed(503);
  const identity = user.identity;
  if (action === "review" || action === "approve") {
    if (!identity?.tag || body.tag !== identity.tag) throw failed(409);
    if (typeof body.code !== "string" || !/^[A-HJ-NP-Z2-9]{8}$/.test(body.code)) throw failed(400);
    const path = "devices/" + body.code;
    const device = await (await call(path)).json();
    if (device.userCode !== body.code || device.project?.projectId !== "ekza-space" ||
        device.scope !== "space-session" || device.status !== "pending") throw failed(410);
    if (action === "approve") await call(path + "/approve", "POST", { scope: "space-session" });
    return { code: device.userCode };
  }
  return { id: user.id, username: identity?.handle || user.username, tag: identity?.tag, displayName: identity?.displayName };
}
