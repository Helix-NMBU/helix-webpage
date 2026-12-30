/** Used when the control that opened a dialog is gone. */
export function focusBomTab() {
  document.querySelector<HTMLButtonElement>('[data-bom-tabs] [role="tab"][aria-selected="true"]')?.focus();
}
