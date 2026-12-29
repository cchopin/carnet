# Syncing Carnet across several devices

[Français](synchronisation.md) | **English**

Each Carnet space is a Git repository. To find your notes elsewhere, your devices only need to share the same remote repository, on GitHub for example. You can mix Mac, Windows, Linux and phones.

This guide starts from scratch: one computer that already has notes, then a second computer or a phone.

- [Step 1: create a private repository](#step-1-create-a-private-repository-per-space)
- [Step 2: connect the first computer](#step-2-connect-the-first-computer)
- [Step 3: add another computer](#step-3-add-another-computer)
- [Step 4: add a phone or a tablet](#step-4-add-a-phone-or-a-tablet)

## What you need

- Carnet installed on each device (see the [README](../README.en.md#install)).
- A GitHub account.
- A way to identify yourself to GitHub:

| Device | Git | SSH key | GitHub token |
| --- | --- | --- | --- |
| Mac | the one from the system | Yes | Yes |
| Windows | [Git for Windows](https://git-scm.com/download/win), to install | Yes | Yes |
| Linux | `git` package, to install | Yes | Yes |
| Android, iPhone, iPad | included in Carnet | No | Yes, required |

On a computer, the SSH key and the token work equally well: use the SSH key if you already have one, the token otherwise. Your devices do not have to use the same method.

The iPhone and iPad app is not on the App Store yet; the Android app is a trial version.

### With an SSH key (computer)

In a terminal (PowerShell on Windows):

```sh
ssh -T git@github.com
```

If the answer starts with "Hi" followed by your username, this computer is ready. Otherwise, create a key:

```sh
ssh-keygen -t ed25519
```

Then copy its public part:

| System | Command |
| --- | --- |
| Mac | `pbcopy < ~/.ssh/id_ed25519.pub` |
| Windows (PowerShell) | `Get-Content ~/.ssh/id_ed25519.pub \| Set-Clipboard` |
| Linux | `cat ~/.ssh/id_ed25519.pub`, then copy the line shown |

Paste it into GitHub > Settings > SSH and GPG keys > New SSH key. Do this once per computer: each one keeps its own key.

On Windows, the key must also be loaded into the SSH agent: start the "OpenSSH Authentication Agent" service, then run `ssh-add`.

### With a GitHub token (phone or computer)

A token is a password limited to what you choose. You create it on GitHub, from a computer or from the browser of the phone:

1. Open GitHub > Settings > Developer settings > Personal access tokens > [Fine-grained tokens](https://github.com/settings/personal-access-tokens/new).
2. Give it a name ("Carnet phone", for example) and an expiration date.
3. Under "Repository access", choose "Only select repositories", then only your notes repositories.
4. In the repository permissions, set "Contents" to "Read and write". Nothing else is needed.
5. Create the token and copy it right away: GitHub shows it only once.

The address of the repository is then the `https` one, which looks like `https://github.com/your-account/carnet-work.git`.

One token per device is safer: if you lose your phone, you delete its token without touching the others. Carnet keeps the token in the secure storage of the system (Keychain on Mac, iPhone and iPad, Credential Manager on Windows, desktop keyring on Linux, Keystore on Android) and does not write it in plain text to any file.

## Step 1: create a private repository per space

On GitHub, create a **private** and **empty** repository (no README, no license, no `.gitignore`) for each space, for example `carnet-work` and `carnet-personal`. Note its address: `git@github.com:your-account/carnet-work.git` with an SSH key, `https://github.com/your-account/carnet-work.git` with a token.

With the `gh` tool, this takes one line:

```sh
gh repo create carnet-work --private
```

A space without a remote repository stays on its device.

## Step 2: connect the first computer

This is the one that has the notes. For each space to sync:

1. Display the space.
2. **If it is to be encrypted, do it now, before giving the address of the repository**: File > "Space encryption...". Once notes have been sent unencrypted, they remain readable in the history of the repository.
3. If you turned encryption on, **back up the key right away** from the same dialog (copy it or export it to a file), in your password manager. Without it, no other device will be able to read the space, and the copy on GitHub cannot be read.
4. Open the space switcher > "Remote repository..." (or the File menu). Paste the address of the repository, and the token if the address is an `https` one.
5. Confirm with "Save and sync". The indicator at the top right changes to "Up to date".

Starting on a phone, without a computer? You can: "Start without a repository", then "Remote repository..." in the space menu. Only encryption has to be turned on from a computer.

## Step 3: add another computer

1. Install Carnet and prepare the SSH key or the token of this computer (see above).
2. At first launch, or from the space switcher > "Add a space...", give:
   - the **same name** as on the first computer (`work`, for example);
   - an empty folder, for example `~/Carnet/work`;
   - the address of the repository in the "Remote repository" field.
3. Carnet clones the repository: your notes appear.
4. If the space is encrypted, Carnet shows it as "Space locked" and asks for the key. Paste it, or give the exported file.

Do the same for each space.

Keep the same space names everywhere: links from one space to another (`[[personal:Reading list]]`) rely on this name.

## Step 4: add a phone or a tablet

1. Create a [GitHub token](#with-a-github-token-phone-or-computer) for this device. SSH keys are not supported on phones.
2. At first launch, tap "Get my notes". Later on, tap the name of the space at the top of the list, then "Add a space...".
3. Give the **same space name** as on the computer, the `https://` address of the repository, then paste the token into the field that appears.
4. Your notes arrive. The first time can take a while if the repository holds many images.

**If the space is encrypted**, the phone shows it as "Space locked":

1. On the computer, open File > "Space encryption...", then "Copy the key".
2. Pass it through your password manager rather than by email or in a chat.
3. On the phone, tap the sync indicator, paste the key and tap "Unlock".

The phone syncs the space on screen when you open Carnet and when you leave it. Tapping the indicator syncs right away.

## Day to day

On a computer, Carnet syncs without you having to think about it:

- **at launch**, it fetches what has changed on the repository;
- **after 5 minutes without typing** (adjustable in the settings), it saves and pushes;
- **on closing**, it saves and pushes too.

There is only one habit to take when you move from one device to another:

- on the one you are leaving, check that the indicator says "Up to date";
- on the computer you are moving to, if Carnet was already open, run File > "Sync now" (Cmd+Shift+S on a Mac, Ctrl+Shift+S on Windows and Linux). Carnet does not look for changes by itself during a session: it does so at launch and at each push.

## If the same note changed on both sides

Nothing is overwritten. If the changes are in different passages, they are merged automatically. Otherwise, Carnet shows the two versions and you choose: the one from this device, the one from the repository, or both (the version from this device is then kept in a copy). "Cancel the sync" goes back to the state before.

## What is synced, and what is not

| Follows the space on every device | Stays specific to each device |
| --- | --- |
| Notes, images and attachments | The list of spaces and their folder (except the spaces of a shared repository, which the repository declares) |
| Version history | Settings (delay, meeting shortcut, launch at login) |
| Favorites and templates (`.carnet/` folder) | Open tabs and recent notes |
| The secrets you chose to ignore (their fingerprint only) | The token and the encryption key, kept in the secure storage of the system |

## One repository for everything, or one per space?

The steps above give each space its own repository. There are three ways to organize yourself:

- **A single space, a single repository**: the simplest. One space (for example `carnet`, in `~/Carnet`) where your areas are folders: `work/`, `personal/`.
- **One repository per space**: useful if only a part has to be encrypted, shared with another account, or absent from some devices.
- **Several spaces in one repository**: the repository is cloned into `~/Carnet`, and each space is one of its folders (`~/Carnet/work`, `~/Carnet/personal`). You keep the switch between spaces, with a single sync and a single encryption key. Carnet recognizes its repository by the `.carnet` folder at its root; it never touches the repository of another project. Each sync sends the notes of all the spaces in the repository.

For this last way, on the first computer: clone the repository (`git clone git@github.com:you/carnet.git ~/Carnet`), create `~/Carnet/.carnet` if it does not exist, then add one space per folder in Carnet, without giving a remote repository. Carnet records the list of these spaces in the repository (`.carnet/espaces.json` at its root).

On the other computers, one step is enough: add a space, with any name, in an empty folder (for example `~/Carnet`) with the address of the repository. After cloning, Carnet reads the list and replaces this space with those of the repository, with their names. From then on, a space added, renamed or removed on one computer is also added, renamed or removed on the others at their next sync; removing a space never deletes its files.

To add a space to this repository, "Add a space..." is enough: Carnet suggests a folder in the repository, and there is no address to give. A space created in a folder outside the repository (the dialog says so) stays on this computer as long as it does not have its own remote repository.

## If something goes wrong

- **"Access refused" with a token**: the token has expired, does not cover this repository, or does not have "Contents" for reading and writing. The address may also be mistyped: GitHub answers the same way. Create a new token if needed, then paste it into "Remote repository...", with the same address.
- **"Access refused" with an SSH key**: run `ssh -T git@github.com` again on this computer. If it works in the terminal but not in Carnet, your SSH agent is only declared in the configuration of the shell; declare it with `IdentityAgent` in `~/.ssh/config`. On Windows, check that the key is in the agent (`ssh-add -l`).
- **"Space locked"**: the encryption key is missing on this device. Get it from where you backed it up, or show it on the first computer (File > "Space encryption...").
- **"Push blocked: secret detected"**: a note contains a password or a token. Carnet gives the note and the line; remove the secret, or accept it with "Ignore this secret".
- **A note cannot be fetched on Windows**: Windows refuses some file names, for example with `:` or `?`. Rename the note on another device.
- **A Git lock is reported**: Carnet or Git was interrupted abruptly. The message says what to do.
- **A device is lost or replaced**: your notes are on GitHub. Delete the SSH key or the token of that device from GitHub, then do step 3 or 4 again on the new one. For an encrypted space, you need the key you backed up.

How each mechanism works is described in the [full guide](guide.en.md).
