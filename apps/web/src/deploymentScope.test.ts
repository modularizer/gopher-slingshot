/** Production hosts share the original GitHub Pages room and deployment scope. */
import { describe, expect, it } from "vitest";
import { sharedDeploymentScope } from "./deploymentScope";

describe("sharedDeploymentScope", () => {
  it("maps the custom domain to the existing GitHub Pages scope", () => {
    expect(sharedDeploymentScope("https://gopher.torinhalsted.com")).toBe(
      "https://modularizer.github.io",
    );
    expect(sharedDeploymentScope("https://gopher.torinhalsted.com/")).toBe(
      "https://modularizer.github.io/gopher-slingshot/",
    );
  });

  it("leaves the existing production and unrelated scopes unchanged", () => {
    expect(sharedDeploymentScope("https://modularizer.github.io")).toBe(
      "https://modularizer.github.io",
    );
    expect(sharedDeploymentScope("https://modularizer.github.io/gopher-slingshot/")).toBe(
      "https://modularizer.github.io/gopher-slingshot/",
    );
    expect(sharedDeploymentScope("https://preview.example/")).toBe("https://preview.example/");
  });
});
