/**
 * Registers No Peek's two typefaces on the LeetCode page. @font-face rules
 * inside a shadow root are ignored, so they go in the document, under names
 * of our own that can't collide with LeetCode's. The files are bundled with
 * the extension (web_accessible_resources), so nothing is fetched from the web.
 */
export function registerFonts(): () => void {
  const id = "no-peek-fonts";
  if (document.getElementById(id)) return () => undefined;
  const url = (file: string) => chrome.runtime.getURL(`fonts/${file}`);
  const style = document.createElement("style");
  style.id = id;
  style.textContent = `
    @font-face { font-family: "NP Big Shoulders"; src: url("${url("big-shoulders.woff2")}") format("woff2");
      font-weight: 100 900; font-display: swap; }
    @font-face { font-family: "NP Atkinson"; src: url("${url("atkinson-hyperlegible-next.woff2")}") format("woff2");
      font-weight: 200 800; font-display: swap; }
  `;
  (document.head ?? document.documentElement).appendChild(style);
  return () => style.remove();
}
