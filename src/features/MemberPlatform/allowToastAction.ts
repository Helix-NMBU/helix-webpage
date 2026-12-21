export function allowToastAction(event: Event) {
  if (event.target instanceof Element && event.target.closest("[data-sonner-toast]")) event.preventDefault();
}
