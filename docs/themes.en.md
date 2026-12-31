# Making your own theme

[Français](themes.md) | **English**

A Carnet theme is a small JSON file: a name and twelve colors, for dark mode, light mode or both. Carnet works out every other color of the interface from them (hover states, borders, code backgrounds, diagrams...).

## Step by step

1. Open the "Appearance" window (Cmd+K or Ctrl+K, then "Appearance") and pick the theme closest to what you want.
2. Click "Save this theme to a file...".
3. Open the file in a text editor. Change `name`, then the colors.
4. Click "Import a theme..." and choose the file. The theme applies at once and appears under "My themes".
5. To adjust it, edit the file and import it again: a theme with the same name is replaced.

On a phone, you can import a theme but not save one: prepare the file on a computer. The Android trial version 0.8.0-beta.2 does not offer importing yet.

## A complete example

```json
{
  "name": "Night forest",
  "dark": {
    "background": "#10201a",
    "sidebar": "#0b1813",
    "text": "#d9e8df",
    "muted": "#8fa89a",
    "accent": "#6fcf97",
    "error": "#f28b82",
    "number": "#f2a65a",
    "property": "#e8d174",
    "string": "#8fd694",
    "type": "#74d3c9",
    "function": "#82b7f0",
    "keyword": "#c3a1f0"
  },
  "light": {
    "background": "#f6faf6",
    "sidebar": "#e8f0e9",
    "text": "#22332a",
    "muted": "#5f7366",
    "accent": "#1f7a4d",
    "error": "#b3372f",
    "number": "#b05a14",
    "property": "#8a6d00",
    "string": "#2f7d3b",
    "type": "#0f7c78",
    "function": "#2a63b5",
    "keyword": "#7b46b8"
  }
}
```

All twelve colors are required in each mode you include, written as `#rrggbb`.

| Key | Where it is used |
|---|---|
| `background` | background of the note |
| `sidebar` | background of the sidebar |
| `text` | text |
| `muted` | secondary text, comments in code |
| `accent` | links, selection, active buttons |
| `error` | error messages, inline code |
| `number` | numbers in code, sync pending |
| `property` | folder icons, properties in code |
| `string` | strings in code, sync done |
| `type` | types in code |
| `function` | functions in code |
| `keyword` | keywords in code |

The names used in version 0.9.0 (`red`, `orange`, `yellow`, `green`, `cyan`, `blue`, `purple`, in the order of the last seven rows) are still accepted: a theme you already wrote imports unchanged. Conversely, a file that uses the new names requires Carnet 0.9.1 or later.

## One mode only

You can write only `dark` or only `light`. In the other mode, Carnet keeps its usual colors. On a computer, choose "Dark" or "Light" at the top of the "Appearance" window to stay in the mode of your theme.

## Cloudy background and terminal look

Two optional keys:

- `clouds` adds a cloudy background: two colors per mode, bold in the sidebar and faint behind the note.
- `terminal`, set to `true`, puts the whole interface in a fixed-width font, with screen lines in dark mode and the striped rows of printer paper in light mode.

```json
{
  "name": "Storm",
  "dark": {
    "background": "#12131a",
    "sidebar": "#171923",
    "text": "#dfe3f0",
    "muted": "#959cb5",
    "accent": "#8fb4ff",
    "error": "#ff8a8a",
    "number": "#ffb07a",
    "property": "#f0d880",
    "string": "#9adfa0",
    "type": "#7fdcec",
    "function": "#8fb4ff",
    "keyword": "#c9a6ff"
  },
  "clouds": { "dark": ["#2f4a8a", "#5a3a7a"] }
}
```

## Readability

Carnet moves a text color toward white or black when it would be hard to read on your background, so a color on screen can differ slightly from the one in the file. `background` and `sidebar` must both be light or both be dark: no text is readable on white and on black at once, and Carnet then refuses the theme.

## If the import is refused

The message says what to fix, and nothing is changed.

| Message | What to do |
|---|---|
| "This file is not valid JSON" | Often a comma is missing between two lines, or there is one too many after the last. |
| "dark.error: a color like #1a2b3c is expected" | The color is missing or badly written. `red`, `#f00` and `rgb(...)` are not accepted. |
| "name: a name of 1 to 40 characters is expected" | Give the theme a name, or shorten it. |
| "no text is readable on both..." | Bring `background` and `sidebar` closer together. |

## Sharing a theme

- Send the file: the other person imports it the same way. A theme only contains colors and a name, never code.
- To suggest it to everyone, open [an issue on GitHub](https://github.com/cchopin/carnet/issues) and paste the content of the file. If it is accepted, it will join the themes that come with Carnet.

Imported themes stay on the device, like the choice of theme: they are not sent to your repository. Import the file on each of your devices, and keep it: to remove a theme, click the cross on its preview.
