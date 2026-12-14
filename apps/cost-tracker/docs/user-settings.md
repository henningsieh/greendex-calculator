# User settings

## SPA account menu

The avatar at the bottom of the `/app` destination rail uses the current session User's initials. Open it to see the saved name and email, navigate to Account settings, or change Theme or Language without leaving the current task. The Account settings link marks `/app/settings` as the current destination.

Theme and language choices apply immediately. Themes are saved in the current browser and Follow device tracks system light/dark changes. Language is stored in the URL: changing it keeps the current route, query and fragment. SPA language pickers share a guard so an active editor can prevent a change that would lose a draft.

Log out asks for confirmation before ending the current session. Cancelling returns focus to the avatar. While signing out, the action is unavailable; a failure leaves the User signed in and allows retry. A successful logout replaces the current location with the localized landing page.

## SPA Settings overview

`/app/settings` opens with the overview visible, no context column and no editor, even when the previous workspace panel was expanded. **Profile** shows the saved name and read-only email. **This browser** shows the selected appearance and language. Open a row to enter its named editor; the selected row is highlighted. The editor uses the shared panel controls and starts at the saved workspace width. Resizing, expanding and closing here leave the workspace preferences unchanged. On narrow screens the editor takes the entire work area. Closing restores focus to the row that opened it.

The name editor saves only the current User's trimmed name (2–80 characters) through the existing authentication procedure. Save is unavailable for an unchanged name or while a save is pending. A failed save keeps the draft for retry. A successful save updates the overview and rail identity and refreshes the session-backed shell. Cancel abandons the draft directly. Closing the panel, switching editors or choosing a different language from the rail asks before discarding a changed name. Keep editing and dismissing the dialog both leave the draft intact.

Appearance offers Follow device and the four Erasmus preview palettes. Changes and the `D` shortcut preference apply immediately and are remembered by this browser. The shortcut is inactive while typing. The Language editor lists all supported languages by native name and applies the selection immediately, preserving the route, query and fragment. Both editors and the rail menu reflect the same preference selections.

## Legacy settings

The protected `/user-settings` route has separate Appearance and Account details tabs; only the selected concern is rendered.

### Appearance

- Appearance offers the device setting and four Erasmus palettes: Light, Dark, Midnight, and Violet. The device setting follows system light/dark changes; a named palette stays fixed.
- Choices apply immediately and are saved in the current browser, not to the account. The preview cards use the same theme tokens as the application.
- The `D` shortcut switches to a fixed Light or Dark palette from any route while enabled. It is inactive while typing. The Appearance tab also lets users turn it off for this browser.

### Account name

The edit-name form validates on the client with React Hook Form, `zodResolver`, and `EditNameSchema`. The feature schema starts with `createUpdateSchema(user)` from the shared Drizzle auth table, then selects and refines the user-editable `name` field. `EditNameValues` is inferred from that schema.

The signed-in user updates their own name through the Cost Tracker authentication oRPC procedure. That procedure validates the application contract, forwards request cookies to Better Auth, and returns a safe result. A successful update refreshes the route so the server-rendered navigation receives the current session name. Email is shown for identity context but is not editable in this feature.

### Ownership

```text
src/features/user-settings/
├── components/
│   ├── edit-name-form.tsx
│   ├── theme-settings.tsx
│   └── user-settings-tabs.tsx
├── types.ts
└── validation-schemas.ts
```

The route passes server-loaded session data into the feature-owned tab composition; shared navigation and theme-provider mechanics remain in `src/components/`. Feature-local tests cover tab separation, persisted-name schema boundaries, form validation, pending state, Better Auth success and failure, and session UI refresh.
