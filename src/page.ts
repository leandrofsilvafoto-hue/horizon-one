/** Find an element of index.html by id. */
export const el = <E extends HTMLElement = HTMLElement>(id: string) => document.getElementById(id) as E;
export const show = (e: Element, on: boolean) => e.classList.toggle('hide', !on);
