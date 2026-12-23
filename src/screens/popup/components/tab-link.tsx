import type { JSX } from "solid-js";

import { openInTab } from "@/screens/popup/actions";

/** Without the click handler, the browser would open the page inside the popup. */
export const TabLink = (props: {
  href: string;
  title: string;
  class: string;
  children: JSX.Element;
}) => {
  const handleClick = (event: MouseEvent) => {
    if (event.ctrlKey || event.shiftKey || event.altKey || event.metaKey) return;
    event.preventDefault();
    openInTab(props.href);
  };

  return (
    <a href={props.href} title={props.title} class={props.class} onClick={handleClick}>
      {props.children}
    </a>
  );
};
