import { Dialog as Modal } from '@base-ui/react/dialog';
import { X } from 'lucide-react';

/** Use the same focus trap on the field, in practice and in the menus. */
export const Dialog = Modal.Root;

/** Course typography and spacing come from the painted card. */
export function DialogTitle(props: Modal.Title.Props) {
  return <Modal.Title data-slot="dialog-title" {...props} />;
}

/** Base UI connects this description to the active popup. */
export function DialogDescription(props: Modal.Description.Props) {
  return <Modal.Description data-slot="dialog-description" {...props} />;
}

/** Keep the first tap free of button variants and utility-class merging.
 * Practice and Pause provide their own exit inside the card. */
export function DialogContent({
  children,
  className,
  showCloseButton = true,
  ...props
}: Omit<Modal.Popup.Props, 'className'> & {
  className: string;
  showCloseButton?: boolean;
}) {
  return (
    <Modal.Portal>
      <Modal.Backdrop
        data-slot="dialog-overlay"
        className="fixed inset-0 isolate z-50 duration-100 data-open:animate-in data-open:fade-in-0 data-closed:animate-out data-closed:fade-out-0"
      />
      <Modal.Popup
        data-slot="dialog-content"
        className={'grid z-50 outline-none ' + className}
        {...props}
      >
        {children}
        {showCloseButton && (
          <Modal.Close
            data-slot="dialog-close"
            aria-label="Close"
            className="transition-all"
          >
            <X aria-hidden="true" />
          </Modal.Close>
        )}
      </Modal.Popup>
    </Modal.Portal>
  );
}
