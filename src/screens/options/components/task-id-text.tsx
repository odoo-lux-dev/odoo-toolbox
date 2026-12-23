import { For, Show } from "solid-js";

const TASK_ID_PLACEHOLDER = "{{task_id}}";

export const TaskIdText = (props: { text: string }) => {
  const parts = () => props.text.split(TASK_ID_PLACEHOLDER);
  return (
    <For each={parts()}>
      {(part, index) => (
        <>
          {part}
          <Show when={index() < parts().length - 1}>
            <code class="border-0 bg-transparent p-0 font-mono text-meta text-accent">
              {TASK_ID_PLACEHOLDER}
            </code>
          </Show>
        </>
      )}
    </For>
  );
};
