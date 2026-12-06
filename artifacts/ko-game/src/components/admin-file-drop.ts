/**
 * Drag-and-drop for every file field in the admin screens at once: drop a file on a file button
 * (or the box around it) and it goes through that field's own upload, exactly as if it had been picked.
 */
const ZONE_CLASS = "admin-file-drop-target";

function fileInputNear(start: EventTarget | null): HTMLInputElement | null {
  let node = start instanceof Element ? start : null;
  for (let depth = 0; node && depth < 5; depth++, node = node.parentElement) {
    if (node instanceof HTMLInputElement && node.type === "file") return node;
    const inputs = node.querySelectorAll<HTMLInputElement>('input[type="file"]');
    if (inputs.length === 1) return inputs[0]!;
    if (inputs.length > 1) return null; // ambiguous box: let the person aim at one field
  }
  return null;
}

/** True when the file fits the field's `accept` list (".mp3", "audio/*", "image/png", …). */
export function acceptsFile(accept: string, file: { name: string; type: string }) {
  const rules = accept.split(",").map((r) => r.trim().toLowerCase()).filter(Boolean);
  if (!rules.length) return true;
  const name = file.name.toLowerCase(), type = file.type.toLowerCase();
  return rules.some((rule) => rule.startsWith(".") ? name.endsWith(rule) : rule.endsWith("/*") ? type.startsWith(rule.slice(0, -1)) : type === rule);
}

export function installAdminFileDrop(root: HTMLElement) {
  let lit: Element | null = null;
  const light = (el: Element | null) => { if (lit === el) return; lit?.classList.remove(ZONE_CLASS); lit = el; lit?.classList.add(ZONE_CLASS); };
  const zoneOf = (input: HTMLInputElement) => input.closest("label") ?? input.parentElement;
  const hasFiles = (e: DragEvent) => Array.from(e.dataTransfer?.types ?? []).includes("Files");
  const over = (e: DragEvent) => {
    if (!hasFiles(e)) return;
    const input = fileInputNear(e.target);
    if (!input || input.disabled) { light(null); return; }
    e.preventDefault();
    if (e.dataTransfer) e.dataTransfer.dropEffect = "copy";
    light(zoneOf(input));
  };
  const leave = (e: DragEvent) => { if (!e.relatedTarget || !root.contains(e.relatedTarget as Node)) light(null); };
  const drop = (e: DragEvent) => {
    if (!hasFiles(e)) return;
    const input = fileInputNear(e.target);
    light(null);
    if (!input || input.disabled) return;
    e.preventDefault();
    const files = Array.from(e.dataTransfer?.files ?? []).filter((f) => acceptsFile(input.accept, f));
    if (!files.length) {
      input.closest("label,div")?.animate?.([{ transform: "translateX(-4px)" }, { transform: "translateX(4px)" }, { transform: "none" }], { duration: 220 });
      return;
    }
    const transfer = new DataTransfer();
    (input.multiple ? files : files.slice(0, 1)).forEach((f) => transfer.items.add(f));
    input.files = transfer.files;
    input.dispatchEvent(new Event("change", { bubbles: true }));
  };
  // Dropping a file anywhere else must not navigate away from the admin page.
  const stray = (e: DragEvent) => { if (hasFiles(e) && !fileInputNear(e.target)) e.preventDefault(); };
  root.addEventListener("dragover", over);
  root.addEventListener("dragleave", leave);
  root.addEventListener("drop", drop);
  window.addEventListener("dragover", stray);
  window.addEventListener("drop", stray);
  return () => {
    light(null);
    root.removeEventListener("dragover", over);
    root.removeEventListener("dragleave", leave);
    root.removeEventListener("drop", drop);
    window.removeEventListener("dragover", stray);
    window.removeEventListener("drop", stray);
  };
}
