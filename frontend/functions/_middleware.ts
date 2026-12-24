import posts from "../generated/static-posts.json";
import drafts from "../generated/unpublished-static-post-slugs.json";
import { normalizePath, publicPaths } from "../shared/seo";

const publicPages = new Set(publicPaths(posts));
const unpublished = new Set<string>(drafts);
const privatePage = /^\/(login|register|account|feedback|gallery)(\/|$)|^\/admin(?:\/|$)/;
type Bindings = { DB: D1Database; ASSETS: Fetcher };

// Keep this independent of the main site's routes and session cookies.
const experienceAssets = new Set([
  "/style.css", "/app.js", "/gestures.js", "/heart-scene.js", "/heart-shape.js",
  "/vendor/three.module.js", "/vendor/vision_bundle.mjs", "/vendor/hand_landmarker.task",
  "/vendor/THREE-LICENSE.txt", "/vendor/MEDIAPIPE-LICENSE.txt", "/vendor/MEDIAPIPE-README.md",
  "/vendor/wasm/vision_wasm_internal.js", "/vendor/wasm/vision_wasm_internal.wasm",
  "/vendor/wasm/vision_wasm_nosimd_internal.js", "/vendor/wasm/vision_wasm_nosimd_internal.wasm",
]);
async function experience(request: Request, url: URL): Promise<Response> {
  const headers = new Headers({ "X-Robots-Tag": "noindex, nofollow", "X-Content-Type-Options": "nosniff" });
  if (request.method !== "GET" && request.method !== "HEAD") {
    headers.set("Allow", "GET, HEAD");
    return new Response("Method not allowed", { status: 405, headers });
  }
  const path = url.pathname.slice("/Christmas".length) || "/";
  const document = path === "/" || path === "/index.html";
  if (!document && !experienceAssets.has(path)) {
    return new Response("Not found", { status: 404, headers });
  }
  const target = new URL(document ? "/" : path, "https://christmas.mavicer.chatgpt.site");
  let upstream: Response;
  try {
    upstream = await fetch(target.href, { method: request.method, redirect: "manual" });
  } catch {
    return new Response("Service temporarily unavailable", { status: 502, headers });
  }
  if (!upstream.ok) {
    return new Response("Service temporarily unavailable", { status: 502, headers });
  }
  for (const key of ["Content-Type", "Cache-Control", "ETag", "Last-Modified"]) {
    const value = upstream.headers.get(key);
    if (value) headers.set(key, value);
  }
  if (document) {
    headers.set("Content-Type", "text/html; charset=utf-8");
    headers.set("Cache-Control", "no-store");
    headers.set("Permissions-Policy", "camera=(self), microphone=()");
    headers.set("X-Frame-Options", "DENY");
    headers.delete("ETag");
    headers.delete("Last-Modified");
  }
  const response = new Response(request.method === "HEAD" ? null : upstream.body, { status: upstream.status, headers });
  if (!document || request.method === "HEAD") return response;
  return new HTMLRewriter().on("head", {
    element(element) {
      element.prepend('<base href="/Christmas/"><meta name="robots" content="noindex, nofollow">', { html: true });
    }
  }).transform(response);
}

export const onRequest: PagesFunction<Bindings> = async ctx => {
  const url = new URL(ctx.request.url);
  // Preserve API routing, sessions and origin validation exactly as before.
  if (url.pathname.startsWith("/api/")) return ctx.next();
  if (url.hostname === "www.mavicer.cc") {
    url.hostname = "mavicer.cc";
    return Response.redirect(url.href, 308);
  }
  if (url.pathname === "/Christmas" || url.pathname.startsWith("/Christmas/")) return experience(ctx.request, url);
  if (url.pathname === "/robots.txt" && url.hostname !== "mavicer.cc")
    return new Response("User-agent: *\nDisallow: /\n", { headers: { "Content-Type": "text/plain; charset=utf-8", "X-Robots-Tag": "noindex" } });

  let path = normalizePath(url.pathname.replace(/\.html$/, ""));
  const isPublic = publicPages.has(path);
  if ((isPublic || privatePage.test(path)) && path !== url.pathname) {
    url.pathname = path;
    return Response.redirect(url.href, 308);
  }
  const asset = (name: string) => {
    const target = new URL(ctx.request.url); target.pathname = name; target.search = "";
    return ctx.env.ASSETS.fetch(new Request(target, { method: ctx.request.method === "HEAD" ? "HEAD" : "GET" }));
  };
  let response: Response;
  if (privatePage.test(path)) {
    response = await asset("/_shell");
  } else if (!isPublic && /^\/posts\/[^/]+$/.test(path)) {
    const slug = decodeURIComponent(path.slice(7));
    // Keep historical published D1-only URLs working. Static drafts override
    // stale D1 publication flags, just as the existing API does.
    let legacy = false;
    if (!unpublished.has(slug)) {
      try {
        legacy = !!await ctx.env.DB.prepare("SELECT slug FROM post WHERE slug = ? AND published = 1").bind(slug).first();
      } catch {
        return new Response("文章服务暂时不可用", { status: 503, headers: { "X-Robots-Tag": "noindex", "Retry-After": "60" } });
      }
    }
    const page = await asset(legacy ? "/_shell" : "/404");
    response = new Response(page.body, { status: legacy ? 200 : 404, headers: page.headers });
  } else {
    response = await ctx.next();
  }
  const headers = new Headers(response.headers);
  const html = headers.get("Content-Type")?.includes("text/html");
  if (html && !path.startsWith("/appearance-bridge")) headers.set("X-Frame-Options", "DENY");
  const noindex = url.hostname !== "mavicer.cc" || !isPublic || response.status >= 400;
  if (noindex) headers.set("X-Robots-Tag", "noindex, follow");
  let result = new Response(response.body, { status: response.status, statusText: response.statusText, headers });
  if (html && noindex) result = new HTMLRewriter().on('meta[name="robots"]', {
    element(element) { element.setAttribute("content", "noindex, follow"); },
  }).transform(result);
  return result;
};
