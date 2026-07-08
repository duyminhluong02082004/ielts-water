function openParentDetailsElements(element: HTMLElement) {
  let currentElement = element.parentElement;

  while (currentElement) {
    if (currentElement instanceof HTMLDetailsElement) {
      currentElement.open = true;
    }

    currentElement = currentElement.parentElement;
  }
}

export function focusTeacherRepairAnchor(anchorId: string) {
  if (typeof document === "undefined") return false;

  const targetElement = document.getElementById(anchorId);

  if (!targetElement) return false;

  openParentDetailsElements(targetElement);

  targetElement.scrollIntoView({
    behavior: "smooth",
    block: "center",
  });

  targetElement.classList.remove("teacherRepairFocus");

  // Restart animation if the same target is clicked repeatedly.
  void targetElement.offsetWidth;

  targetElement.classList.add("teacherRepairFocus");

  window.setTimeout(() => {
    targetElement.classList.remove("teacherRepairFocus");
  }, 2600);

  return true;
}