import { describe, expect, it } from "vitest";
import nextConfig from "./next.config";

async function directive(name: string) {
  const [{ headers }] = (await nextConfig.headers?.()) ?? [];
  const policy = headers.find(
    (header) => header.key === "Content-Security-Policy",
  )?.value;
  return policy
    ?.split("; ")
    .find((part) => part.startsWith(`${name} `))
    ?.split(" ");
}

describe("Content-Security-Policy", () => {
  it("lets the page read a blob URL it created, so an approved PDF can be downloaded", async () => {
    expect(await directive("connect-src")).toContain("blob:");
  });

  it("still limits connections to our own origin and the known hosts", async () => {
    const sources = await directive("connect-src");
    expect(sources).toContain("'self'");
    expect(sources).not.toContain("*");
  });
});
