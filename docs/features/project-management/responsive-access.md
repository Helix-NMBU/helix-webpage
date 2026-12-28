# Phones and narrow windows

Phones, and windows narrower than 768 CSS pixels, open a small part of the member platform. Everything else needs a window at least 768 px wide on a computer or tablet. Public, partner and sponsor applications keep their own interfaces.

## What opens

[phone-routes.ts](../../../src/features/MemberPlatform/phone-routes.ts) is the only list of supported addresses: sign-in, Home, My tasks and task details. They work from 360 px wide.

- Navigation contains Home, My tasks and the account menu, which holds language, appearance and sign-out.
- Home shows the member's own tasks. It leaves out the calendar and the partner and Finance work whose pages do not open on phones, and does not load them.
- My tasks is always a list. A saved board choice returns on a wider screen. Pipeline follow-ups can be completed in the list, but do not open.
- Task details show title, status, description, comments, properties and files in one column. Members can change status, give a blocked reason, edit the description, comment and add tasks. Other properties are read-only.
- Files in Google Drive can be opened. Attaching, removing and choosing a folder need a wider screen.
- Bill of materials, invoice progress and partner agreements are neither shown nor loaded in task details.

Any other address shows a message and a link to My tasks. Its page does not mount and loads no data. Phones see “Use a desktop computer”, also when turned sideways. Narrow windows on other devices see “Increase your window size”. Tablets without a phone signal use the full platform at supported widths.

This is a layout rule. Authentication and server authorization decide access in the same way on every device.

## Resizing a window

A desktop window that becomes narrow keeps its page mounted, so unsaved input survives. An unsupported page is hidden and inert until the window is wide again. A supported page switches layout in place. Wrap desktop-only parts of a supported page in `WideOnly`, which hides them instead of unmounting them, and read `useMemberViewport().compact` instead of a CSS breakpoint: phones turned sideways are wider than 768 px and still use the phone layout.

Dialogs, sheets, popovers, selects, menus and tooltips share a portal container inside the gate, so they cannot stay above the message.

## Touch and the on-screen keyboard

`member-platform.css` gives controls below `[data-member-layout="phone"]` a touch target of at least 44 px, and fields 16 px text so that iOS does not zoom. `usePhoneKeyboard` follows the visual viewport. Dialogs stay within the visible area with their submit button in view, and the page scrolls to keep the comment field and its button above the keyboard.

Named assignee and Lead badges show only avatars below 1280 px on wider screens. Task details on phones show names, because there is no hover.

## Checks

`tests/browser/phone.pw.ts` covers the screens at 360 × 740 and 390 × 844 in English and Bokmål, the task actions, unsupported addresses, resizing and a simulated keyboard. `MemberViewportGate.test.tsx` covers the route list, phone detection and the message. Google sign-in and the real on-screen keyboard need a manual check on an iPhone and an Android phone.
