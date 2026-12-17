# My Dial configurator

[Open the configurator](https://chowdhuryaj.github.io/my-dial-config/) · [Check reading-room inputs](https://chowdhuryaj.github.io/my-dial-config/room.html)

Edit a My Dial controller from the browser. The editor starts in **Demo** with example profiles. Try the Trackpad, Profiles, Rads, Device, Test & Diag and Learn tabs without plugging anything in.

## Connect a paired dial

1. Open the configurator in desktop Chrome or Edge on an approved computer with Web Serial enabled.
2. Connect a paired S3-GEEK receiver. Close any other serial client using it, including a local Bridge.
3. Choose **Connect USB → Choose S3 receiver**. Select only your known receiver. Check that the header shows **Direct USB**.
4. Use **Files → Export Snapshot** before editing. Keep backups private.
5. Edit the Draft, then choose **Review & save → Save to flash**. Wait for verification before disconnecting. Live tuning, mode switches and diagnostic actions take effect immediately.

The site serves static files. The editor talks to the device through the browser, with no configuration server or analytics. It keeps a recovery copy of connected edits in this tab's session storage. Export a Draft before closing the tab. Demo edits last until you reload or connect.

## Reading-room check

Use the [standalone input checker](https://chowdhuryaj.github.io/my-dial-config/room.html) for a reference layout without opening a serial port. It checks keyboard and wheel events while listening. It cannot identify the keyboard, read a device or confirm microphone or application state. Use **Test & Diag** in the connected editor to check custom bindings.

- Confirm site approval for the receiver's HID and serial interfaces. Use a training workspace without patient information.
- Use **Rads** for dictation. The separate factory Reading Room Deck's Full tile sends F11 on Windows, which can reject a report in [PowerScribe One](https://support.microsoft.com/en-us/powerscribe-one/keyboard-shortcuts-in-powerscribe-one).
- Confirm focus, microphone start and stop, both field directions and your viewer bindings in the actual applications. Switching dial faces keeps the same application focused. Use the workstation controls if unsure.
