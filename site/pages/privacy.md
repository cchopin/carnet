# Privacy of the Carnet app

Carnet collects no data. The publisher runs no server, receives neither your notes, nor your keys, nor your credentials, and does not measure how you use the app. It contains no advertising and no tracking tool.

This page covers Carnet on iPhone, iPad, Android, Mac, Windows and Linux. It is up to date as of 29 December 2026.

## What stays on your device

- **Your notes** are files in the app's folder or, on a computer, in the folder you chose. Carnet does not encrypt them on the device: the system protects them there, like your other files.
- **The token of your repository and the encryption key of a space**, if you give any, are kept in the system's vault: Apple's Keychain, Android's Keystore, Windows Credential Manager or the keyring of your Linux desktop.
- **The iPhone or iPad backup**, if you turned it on, may contain your notes, under Apple's rules. On Android, Carnet excludes them from the Google backup.

## What goes over the network, and to whom

- **Your Git repository**, only if you give one. Carnet sends it your notes and the token you provided, over an encrypted `https` connection, or `ssh` on a computer. The service that hosts this repository, GitHub for example, applies its own privacy rules.
- **If you encrypt the space**, the content of the notes is unreadable when it leaves. The names of files and folders, the dates and the approximate size of files remain visible in the repository.
- **A shared page**, on a computer, only if you ask to share a note: its text and images are published, unencrypted, in a secret gist of your GitHub account. Anyone who has the address can read it.
- **The check for a new version**, on a computer only: Carnet asks GitHub at launch, sending nothing but the request. This can be turned off in the settings.

Without a remote repository, Carnet works on a phone with no network access at all. Images that a note fetches from the web are not loaded.

## The permissions it asks for

- **Notifications**: to remind you of the day's actions.
- **Photos and files**: Carnet only sees the images you choose to add to a note.
- **Calendar**, on Mac only: to prepare the note of the current meeting. Carnet only reads it, and nothing from it is sent to the publisher.

## App stores

If you install Carnet from the App Store or TestFlight, Apple applies its own rules. It may pass on to the publisher overall statistics and, if you agreed to it in the device settings, crash reports. Feedback sent through TestFlight reaches the publisher with whatever you attach to it.

## Deleting your data

Deleting the app from a phone erases the notes stored there. On a computer, the notes stay in their folder. In every case, the remote repository stays in place: it is up to you to delete it at its host.

## Contact

For a question, [open an issue on GitHub](https://github.com/cchopin/carnet/issues), without writing any personal information there: issues are public. For a security flaw, please follow the [private procedure](../../SECURITY.md).

Carnet's code is public: anyone can [check what is written here](https://github.com/cchopin/carnet). What this site does is described in the [legal notice](legal.md).
