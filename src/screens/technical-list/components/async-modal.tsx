import { Show, type JSX } from "solid-js";

import { Alert } from "@/components/ui/alert";
import { Modal, type ModalSize } from "@/components/ui/modal";
import { errorMessage } from "@/utils/error-message";

import type { ModalLoader } from "../modal-loader";

interface AsyncModalProps<T, D> {
  loader: ModalLoader<T, D>;
  title: (target: T) => string;
  size: ModalSize;
  boxClass: string;
  children: (data: D, target: T) => JSX.Element;
}

export const AsyncModal = <T, D>(props: AsyncModalProps<T, D>) => {
  const title = () => {
    const loaded = props.loader.loaded();
    return loaded ? props.title(loaded.target) : undefined;
  };

  return (
    <Modal
      open={!!props.loader.loaded()}
      onClose={props.loader.close}
      title={title()}
      size={props.size}
      boxClass={props.boxClass}
    >
      <div class="mt-3 max-h-[70vh] overflow-auto">
        <Show when={props.loader.loaded()} keyed>
          {(loaded) =>
            "error" in loaded ? (
              <Alert color="error" variant="outline" class="items-start">
                <span class="text-sm">{errorMessage(loaded.error, String(loaded.error))}</span>
              </Alert>
            ) : (
              props.children(loaded.data, loaded.target)
            )
          }
        </Show>
      </div>
    </Modal>
  );
};
