# Confirm an action

The Cost Tracker `/app` layout hosts one confirmation dialog for the entire SPA, including the context column and side panel. Use `useConfirmation()` from `@/features/shell/components/confirmation-provider`; do not render a local dialog beside the trigger.

```tsx
const confirm = useConfirmation();

async function remove(trigger: HTMLElement) {
  const confirmed = await confirm({
    title: t("remove.title"),
    description: t("remove.description"),
    confirmText: t("remove.execute"),
    intent: "destructive",
    returnFocus: trigger,
  });
  if (confirmed) mutation.mutate(id);
}
```

A decision is pending while the dialog is open. Execute closes it before returning `true` or starting any confirmed action. Cancel, Escape, the backdrop, Close, requester unmount and provider teardown return `false`. A concurrent request returns `false` immediately and does not replace the first. Keep mutation pending state, error feedback and retry in the caller; a decision is not a mutation result.

The dialog focuses the safe choice first and contains keyboard focus until it closes. It returns focus to the invoker by default. Pass `returnFocus: () => triggerRef.current` for a menu action whose menu item disappears, such as a destination-rail account action. If the confirmed mutation removes the restored trigger, the caller should provide the next useful focus target.

The default Confirm, Cancel and Close labels come from the localized `common.confirmDialog` bundle. Supply `confirmText` for an action-specific verb and use `cancelText` and `closeText` when the action needs its own labels. Use destructive intent only where the consequence warrants it.

## Declarative confirmation and interactive content

`ConfirmationTrigger` takes the same options through its `confirmation` prop. Provide either `onConfirm` (a synchronous or asynchronous callback) or `href` (an unprefixed app route that uses localized SPA navigation), never both. With neither, the hook simply returns the decision, as in the example above. A callback runs once after Execute and owns its mutation feedback even if it is asynchronous.

The optional `body` accepts rich content, including named controls such as a required reason. The provider owns their form: do not nest another form. Express field requirements with native constraints (for a one-line non-blank reason, `required` and `pattern=".*\S.*"`). Execute stays disabled while the form is invalid. The callback receives the confirmed `FormData`; read and validate the submission at the feature boundary. Cancel never submits it, and each new request begins with a fresh body.

```tsx
<ConfirmationTrigger
  confirmation={{ title, description, body, confirmText, onConfirm }}
>
  {triggerText}
</ConfirmationTrigger>
```

## Account menu

Log out uses the shared dialog with Cancel and Log out actions. Closing or cancelling never sends a sign-out request. Focus returns to the rail avatar, and the menu owns pending feedback and retry after confirmation.

## Settings draft

A changed name uses the shared confirmation before closing the editor, opening a different editor or applying an actual language change from either entry point. Keep editing is the safe choice; dismissing has the same effect. Discard continues the original action after the dialog closes. The close button, target row or rail avatar is the stable focus target when the User keeps editing. The form's explicit Cancel discards without confirming.

## Project workspace

In `/app`, archive, reopen, Project Partnership removal, Project Participation removal and Group Organizer revocation all use the shared dialog. Reopening requires a non-blank reason. The dialog closes before the write; the workspace reports progress and outcomes through SPA notifications and prevents duplicate writes while pending. If reopening fails, opening the confirmation again restores the submitted reason for retry.

The legacy routes outside `/app` still use `useConfirmDialog` from `@/components/confirm-dialog` and render its returned `dialog` beside the trigger.
