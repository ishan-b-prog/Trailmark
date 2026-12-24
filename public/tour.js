export function tour(steps, navigate) {
  document.querySelector("#tm-tour")?.remove();
  const guide = document.createElement("aside");
  guide.id = "tm-tour";
  guide.role = "dialog";
  guide.setAttribute("aria-label", "Guided tour");
  document.body.append(guide);
  let index = 0,
    marked;
  function stop() {
    marked?.classList.remove("tm-spot");
    guide.remove();
    document.removeEventListener("keydown", key, true);
    window.removeEventListener("resize", place);
  }
  function key(e) {
    if (e.key === "Escape") {
      e.stopImmediatePropagation();
      stop();
    }
  }
  function place() {
    const rect = marked?.getBoundingClientRect(),
      h = guide.offsetHeight;
    const below = rect && rect.bottom + h + 28 < innerHeight;
    guide.style.top =
      Math.max(
        10,
        Math.min(
          innerHeight - h - 12,
          below
            ? rect.bottom + 14
            : rect
              ? rect.top - h - 14
              : innerHeight - h - 20,
        ),
      ) + "px";
    guide.style.left =
      Math.max(
        10,
        Math.min(
          innerWidth - guide.offsetWidth - 12,
          rect?.left || innerWidth - 400,
        ),
      ) + "px";
  }
  function show() {
    marked?.classList.remove("tm-spot");
    const [tab, selector, title, copy] = steps[index];
    navigate(tab);
    marked = selector
      .split(",")
      .map((s) => document.querySelector(s))
      .find((x) => x?.offsetWidth);
    if (!marked?.offsetWidth) marked = null;
    marked?.classList.add("tm-spot");
    marked?.scrollIntoView({ block: "nearest", behavior: "instant" });
    guide.innerHTML = `<small>TRAILMARK &nbsp; / &nbsp; ${index + 1} OF ${steps.length}</small><h3>${title}</h3><p>${copy}</p><div><button id="end-tour">Skip</button><button id="prev-tour" ${index ? "" : "disabled"}>Back</button><button id="next-tour">${index === steps.length - 1 ? "Finish" : "Next →"}</button></div>`;
    guide.querySelector("#end-tour").onclick = stop;
    guide.querySelector("#prev-tour").onclick = () => {
      index--;
      show();
    };
    guide.querySelector("#next-tour").onclick = () => {
      if (++index === steps.length) stop();
      else show();
    };
    place();
    guide.querySelector("#next-tour").focus({ preventScroll: true });
  }
  window.addEventListener("resize", place);
  document.addEventListener("keydown", key, true);
  show();
}
