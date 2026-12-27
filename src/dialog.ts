export function ask(
  title: string,
  initial?: string,
  description = "",
  action = "Save",
): Promise<string | null> {
  return new Promise((resolve) => {
    const dialog = document.createElement("dialog");
    dialog.className = "prompt";
    const form = document.createElement("form");
    form.method = "dialog";
    const h = document.createElement("h2");
    h.textContent = title;
    form.append(h);
    if (description) {
      const p = document.createElement("p");
      p.textContent = description;
      form.append(p);
    }
    const input = document.createElement("input");
    if (initial !== undefined) {
      input.value = initial;
      input.required = true;
      input.maxLength = 240;
      input.setAttribute("aria-label", title);
      form.append(input);
    }
    const row = document.createElement("div");
    const cancel = document.createElement("button");
    cancel.type = "button";
    cancel.textContent = "Cancel";
    cancel.onclick = () => dialog.close();
    const ok = document.createElement("button");
    ok.type = "submit";
    ok.textContent = action;
    ok.className = "accept";
    ok.value = "yes";
    row.append(cancel, ok);
    form.append(row);
    dialog.append(form);
    document.body.append(dialog);
    dialog.onclose = () => {
      resolve(
        dialog.returnValue === "yes"
          ? initial === undefined
            ? "yes"
            : input.value.trim()
          : null,
      );
      dialog.remove();
    };
    dialog.showModal();
    if (initial !== undefined) {
      input.focus();
      input.select();
    }
  });
}
export function notice(text: string) {
  const el = document.createElement("div");
  el.className = "notice";
  el.setAttribute("role", "status");
  el.textContent = text;
  document.body.append(el);
  setTimeout(() => el.remove(), 3600);
}
