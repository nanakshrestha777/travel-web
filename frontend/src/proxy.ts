import { NextResponse, type NextRequest } from "next/server";

// Runs before every page. It tells the browser to run only our own scripts,
// each marked with a secret one-time code called a "nonce".
export function proxy(request: NextRequest) {
  const nonce = Buffer.from(crypto.randomUUID()).toString("base64");

  // React needs "unsafe-eval" for error messages while developing, never on the live site.
  const developmentOnly = process.env.NODE_ENV === "development" ? " 'unsafe-eval'" : "";

  const securityPolicy = [
    "default-src 'self'",
    `script-src 'self' 'nonce-${nonce}' 'strict-dynamic'${developmentOnly}`,
    "style-src 'self' 'unsafe-inline'", // Next.js images use inline styles
    "img-src 'self' data:",
    "object-src 'none'",
    "base-uri 'none'",
    "form-action 'self'",
    "frame-ancestors 'none'", // other sites cannot show our pages inside theirs
  ].join("; ");

  // Next.js reads the nonce from the request and adds it to its own scripts.
  const requestHeaders = new Headers(request.headers);
  requestHeaders.set("Content-Security-Policy", securityPolicy);

  const response = NextResponse.next({ request: { headers: requestHeaders } });
  response.headers.set("Content-Security-Policy", securityPolicy);
  return response;
}

// Files such as images and styles do not need the policy.
export const config = {
  matcher: "/((?!_next/static|_next/image|images|icon.svg).*)",
};
