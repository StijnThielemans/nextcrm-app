/** One short cry when a dossier is set to Verloren. Called from that save, never from render. */

export const LOST_CRY_SRC = "/crm/lost-cry.gif";
/** The gif is 24 frames over 2 seconds and does not loop. */
export const LOST_CRY_MS = 2000;

export function playLostCry(): void {
  if (typeof document === "undefined" || typeof window === "undefined") return;
  const img = document.createElement("img");
  img.src = LOST_CRY_SRC;
  img.alt = "";
  img.draggable = false;
  img.setAttribute("data-lost-cry", "");
  img.setAttribute("aria-hidden", "true");
  img.style.position = "fixed";
  img.style.left = "50%";
  img.style.top = "46%";
  img.style.transform = "translate(-50%, -50%)";
  img.style.width = "min(78vw, 560px)";
  img.style.height = "auto";
  img.style.pointerEvents = "none";
  img.style.zIndex = "80";
  img.style.userSelect = "none";
  document.body.appendChild(img);

  const started = performance.now();
  const frame = (time: number) => {
    const elapsed = time - started;
    const fadeStart = LOST_CRY_MS * 0.78;
    const fade = elapsed < fadeStart ? 1 : Math.max(0, 1 - (elapsed - fadeStart) / (LOST_CRY_MS - fadeStart));
    img.style.opacity = String(fade);
    if (elapsed < LOST_CRY_MS) requestAnimationFrame(frame);
    else img.remove();
  };
  requestAnimationFrame(frame);
}
