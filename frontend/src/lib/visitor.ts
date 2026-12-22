import { headers } from "next/headers";

// Headers that tell the API which visitor a request is for, so its rate limits count
// each visitor on their own instead of the whole website as one (see api/src/lib/clientIp.js).
// Use only for requests made for one visitor, never for pages that are cached and shared.
export async function visitorHeaders(): Promise<Record<string, string>> {
  const secret = process.env.WEBSITE_SECRET;
  if (!secret) {
    return {};
  }

  // The proxy in front of the website adds the visitor's address at the end of this list.
  // Anything before it was sent by the visitor and could be made up, so only the last one is used.
  const forwardedFor = (await headers()).get("x-forwarded-for");
  const visitorIp = forwardedFor?.split(",").at(-1)?.trim();
  if (!visitorIp) {
    return {};
  }

  return { "X-Website-Secret": secret, "X-Visitor-IP": visitorIp };
}
