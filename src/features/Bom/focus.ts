/** Used when the control that opened a dialog is gone. */
export function focusSystemsHeading() {
  document.querySelector<HTMLElement>('[data-systems-heading]')?.focus();
}
