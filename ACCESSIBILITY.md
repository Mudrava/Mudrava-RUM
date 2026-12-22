# Accessibility statement

Last reviewed: 2026-11-27.

Mudrava RUM has two halves, and they have very different accessibility
surfaces:

1. The collector (front-end) is a small async script that records timing
   metrics. It renders nothing, sets no cookies, and adds no visible or focusable
   elements to the page. It cannot interfere with a visitor's assistive
   technology.
2. The dashboard (admin) is where all interaction happens, behind the
   `manage_options` capability.

## What we implement

- The Live Monitor toolbar uses `role="toolbar"` with an `aria-label`, so its
  controls are grouped for screen readers.
- Decorative device/status icons are marked `aria-hidden="true"`.
- Metrics are presented as real text in tables and stat cards - never as
  color-only or image-only indicators. Device type is shown as a word
  ("desktop", "mobile", "tablet") alongside the icon.
- Every interactive control is a native button, select, input or link; keyboard
  operation follows the WordPress admin baseline.
- The unsubscribe page a recipient reaches from an email is a plain document:
  correct `lang` and charset, one `h1`, one paragraph of plain text, no script,
  no cookie banner and nothing that has to be dismissed. Dark text on a white
  card, so it stays legible at default zoom and in a mail-client webview.
- The "Emails are paused" state on the settings page is announced with
  `role="status"`, carries the reason in text, and the fix next to it is a plain
  link rather than a control hidden in a form.
- Every string is translatable through the standard text domain.

The report dialog traps keyboard focus, supports Escape, and returns focus to the trigger. Trend charts include screen-reader numeric tables.

## Known limitations

1. The Live Monitor log view refreshes on a timer; new rows appear without an explicit live-region announcement of each row.

## Feedback

Accessibility defects are treated as bugs. Report them through the
WordPress.org support forum for this plugin or at
[support@mudrava.com](mailto:support@mudrava.com) with the screen, browser and
assistive technology you used.
