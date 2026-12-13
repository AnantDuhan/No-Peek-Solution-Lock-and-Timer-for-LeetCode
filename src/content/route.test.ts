// @vitest-environment happy-dom
import { describe, expect, it } from "vitest";
import { hintTargetForTarget, lockedSectionForTarget } from "./route";

function render(html: string): HTMLElement {
  document.body.innerHTML = html;
  return document.body;
}

describe("hintTargetForTarget", () => {
  it("finds the Topics row", () => {
    render('<div class="group cursor-pointer"><span id="t">Topics</span></div>');
    expect(hintTargetForTarget(document.getElementById("t"))).toEqual({ kind: "topics" });
  });

  it("finds a hint row and its number", () => {
    render('<div class="group cursor-pointer"><div><span id="h">Hint 2</span></div></div>');
    expect(hintTargetForTarget(document.getElementById("h"))).toEqual({ kind: "hint", number: 2 });
  });

  it("finds topic tag links", () => {
    render('<a href="/tag/hash-table/"><span id="tag">Hash Table</span></a>');
    expect(hintTargetForTarget(document.getElementById("tag"))).toEqual({ kind: "topics" });
  });

  it("finds the Topics chip under the title", () => {
    render('<div class="cursor-pointer flex"><svg></svg><span id="chip">Topics</span></div>');
    expect(hintTargetForTarget(document.getElementById("chip"))).toEqual({ kind: "topics" });
  });

  it("leaves other rows and the editor alone", () => {
    render(
      '<div class="group cursor-pointer"><span id="d">Discussion (120)</span></div>' +
        '<div class="monaco-editor"><span id="code">Hint 1</span></div>',
    );
    expect(hintTargetForTarget(document.getElementById("d"))).toBeNull();
    expect(hintTargetForTarget(document.getElementById("code"))).toBeNull();
  });
});

describe("lockedSectionForTarget", () => {
  it("still finds Discussion", () => {
    render('<div class="group cursor-pointer"><span id="d">Discussion (120)</span></div>');
    expect(lockedSectionForTarget(document.getElementById("d"))).toBe("Discussion");
  });

  it("finds the Editorial link", () => {
    render('<a href="/problems/two-sum/editorial/"><span id="e">Editorial</span></a>');
    expect(lockedSectionForTarget(document.getElementById("e"))).toBe("Editorial");
  });
});
