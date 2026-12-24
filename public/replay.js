// Render a path through the saved material. No external requests or auto-opening links.
export function replayMarkup(steps, index, e, actions) {
  const i = Math.min(Math.max(0, index), steps.length - 1),
    step = steps[i];
  return `<section class="replay">
 <div class="rhead"><b>Research Replay</b><span>Step ${i + 1} of ${steps.length}</span></div>
 <progress aria-label="Replay progress" value="${i + 1}" max="${steps.length}"></progress>
 <div class="rgrid"><nav aria-label="Jump to step">${steps.map((s, j) => `<button type="button" data-step="${j}" aria-current="${i === j ? "step" : "false"}"><i>${j + 1}</i><span><small>${e(s.kind)}</small>${e(s.title)}</span></button>`).join("")}</nav>
 <article aria-live="polite"><small>${e(step.kind)}</small><h2>${e(step.title)}</h2>
 ${step.context ? `<p class="rcontext">${e(step.context)}</p>` : ""}
 ${step.sections
   .filter(([, x]) => x)
   .map(
     ([label, body]) =>
       `<div class="rsection"><b>${e(label)}</b><p>${e(body)}</p></div>`,
   )
   .join("")}
 <div class="rbuttons">${actions(step)}</div></article></div>
 <div class="rfoot"><button type="button" data-step="${i - 1}" ${i === 0 ? "disabled" : ""}>Previous</button>
 <button class="rnext" type="button" data-step="${i === steps.length - 1 ? 0 : i + 1}">${i === steps.length - 1 ? "Restart" : "Next step →"}</button></div></section>`;
}
export function bindReplay(root, move) {
  const wrap = root.querySelector(".replay");
  if (!wrap) return;
  const here = wrap.querySelector("[aria-current=step]");
  here.scrollIntoView({ block: "nearest", inline: "nearest" });
  wrap
    .querySelectorAll("[data-step]")
    .forEach((el) => (el.onclick = () => move(+el.dataset.step)));
  wrap.onkeydown = (ev) => {
    if (!["ArrowLeft", "ArrowRight"].includes(ev.key)) return;
    ev.preventDefault();
    move(
      Math.max(
        0,
        Math.min(
          wrap.querySelectorAll("nav button").length - 1,
          +here.dataset.step + (ev.key === "ArrowLeft" ? -1 : 1),
        ),
      ),
    );
  };
}
