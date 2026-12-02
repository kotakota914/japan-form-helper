# Japan Form Helper

**English** | [日本語](README.ja.md)

A small Chrome extension for the most confusing error on Japanese websites: *"Please enter in full-width characters."*
It reads what each field asks for (全角, 半角, カナ…) and converts what you have already typed, in one click.

<p>
  <img src="docs/popup-light-en.png" alt="Popup in light theme (English)" width="340">
  <img src="docs/popup-dark-ja.png" alt="Popup in dark theme (Japanese)" width="340">
</p>

<img src="docs/form-before-after.png" alt="A sample form before and after one click" width="760">

<sub>Screenshots use the bundled sample form. All names, addresses and numbers are made up.</sub>

**Status:** v0.1.0, an early version. Not yet published on the Chrome Web Store. Install it from source (see below).

## Why

Japanese web forms often accept only one kind of character per field, and reject anything else:

| The form says | It means | Typical mistake |
|---|---|---|
| 全角で入力してください | Full-width characters only | `Taro` instead of `Ｔａｒｏ` |
| 半角数字のみ | Half-width digits only | `０９０` instead of `090` |
| フリガナ(全角カナ) | Name reading, in full-width katakana | `やまだ` or `ﾔﾏﾀﾞ` instead of `ヤマダ` |
| ふりがな | Name reading, in hiragana | `ヤマダ` instead of `やまだ` |
| 半角カナ | Half-width katakana (common for bank account names) | `ヤマダ` instead of `ﾔﾏﾀﾞ` |

If you do not read Japanese well, the error message does not tell you much, and the two versions of a character can look almost identical (`1` and `１`, `-` and `ー`).
Retyping with the right keyboard setting is slow even when you know what is wrong.

This extension fixes the characters you already typed, so you can move on.

## Features

- **One-click fix.** Click the icon, then "Fix fields on this page". Each filled-in field is converted to the kind of characters its label asks for.
- **Cautious by design.** A field is changed only when its rule is clear. Free-text fields, fields with conflicting hints ("全角・半角どちらでも可") and fields with no hint are left alone.
- **A list of what changed, with undo.** The popup shows every change as *before → after*. Undo one field or all of them.
- **Manual conversion for a single field.** Right-click a field (or use the buttons in the popup) to convert it to half-width, full-width, katakana, hiragana or half-width katakana. If you select part of the text, only that part is converted.
- **Correct kana handling.** `ｶﾞ` becomes `ガ` (voiced marks are merged), `ﾊﾟｰﾃｨｰ` becomes `パーティー`, and a long-vowel mark typed as a hyphen in a phone number (`０９０ー１２３４`) becomes `-`.
- **Works with React, Vue and similar frameworks.** Values are set the way the frameworks expect, so the change is not silently reverted.
- **Never submits a form, never touches passwords.** Password inputs are not even read.
- **No account, no server, no storage.** Nothing you typed is saved or sent.
- **English and Japanese UI, light and dark themes.**

## Install from source

1. Download this repository: click **Code → Download ZIP** and unzip it, or run `git clone https://github.com/kotakota914/japan-form-helper.git`.
2. Open `chrome://extensions` in Chrome.
3. Turn on **Developer mode** (top right).
4. Click **Load unpacked** and select the repository folder (the one that contains `manifest.json`).

Requires Chrome 110 or later.

## Usage

1. Fill in the form as usual. Do not worry about full-width or half-width.
2. Click the extension icon, then **Fix fields on this page**.
3. Check the list of changed fields. Click **Undo** next to anything you did not want.
4. Submit the form yourself. The extension never does.

To convert one field by hand, click inside it, then either right-click and choose **Japan Form Helper: convert this field**, or open the popup and use the buttons under **Convert one field**.

### Try it on the sample form

The repository includes a made-up form with every kind of field: [`demo/form.html`](demo/form.html).
Open it in Chrome and use the extension on it.
Because it is a local file, first open the extension's **Details** page in `chrome://extensions` and turn on **Allow access to file URLs**.

## How it works

The extension has no standing access to any site. When you click its icon or its right-click menu, Chrome grants it temporary access to that one tab (`activeTab`). Only then are three small files sent into the page.

```mermaid
flowchart LR
  subgraph Popup["Popup"]
    P["popup.js"]
  end
  subgraph Worker["Service worker"]
    B["background.js<br/>right-click menu"]
  end
  subgraph Page["Web page (only after your click)"]
    G["page.js<br/>finds fields, sets values, keeps undo data"]
    D["detect.js<br/>guesses the wanted type"]
    C["convert.js<br/>converts characters"]
  end

  P -- "1. inject and send a command" --> G
  B -- "1. inject and send a command" --> G
  G -- "2. label, note, pattern…" --> D
  D -- "3. kind of conversion" --> G
  G -- "4. text" --> C
  G -- "5. list of changes" --> P
```

| File | Role |
|---|---|
| `manifest.json` | Declares the extension: name, permissions, and which file does what. |
| `convert.js` | Pure functions that convert characters: full-width ⇔ half-width, hiragana ⇔ katakana, half-width kana ⇔ full-width kana. |
| `detect.js` | Pure function that guesses what a field wants from its label, note, placeholder, `pattern`, type and name. |
| `page.js` | Runs inside the page. Finds text fields, collects the hints around them, sets values, and remembers the old values for undo. |
| `shared.js` | Sends the three files above into the tab and passes commands to them. Used by both the popup and the service worker. |
| `popup.html` / `popup.js` / `popup.css` | The popup: the fix button, the list of changes, and the manual buttons. |
| `background.js` | Service worker. Creates the right-click menu and handles its clicks. |
| `_locales/` | UI text in English and Japanese. |
| `demo/` | A made-up sample form, and a script that checks the conversion results on it. |
| `tests/` | Automated tests. |
| `tools/make_icons.py` | Regenerates the icons. Pure Python, no dependencies. |

### How the wanted type is guessed

`detect.js` looks at the clues in this order and stops at the first one that gives an answer.

| Order | Clue | Example | Result |
|---|---|---|---|
| 0 | Looks like a password, PIN or security code | `type="password"`, 暗証番号, `name="pin"` | Never changed |
| 1 | Words in the label, the note next to the field, or the placeholder | 全角, 半角数字, フリガナ, ふりがな, 半角カナ, "full-width" | That type |
| 1 | Prohibitions | 半角不可, 全角文字は使用できません, 半角カタカナは使用できません | The opposite type |
| 1 | Conflicting words | 全角・半角どちらでも可 | Not changed |
| 2 | The `pattern` attribute | `pattern="[0-9]{6}"` with value `１２３４５６` | The conversion that makes the value match. A value that already matches is not changed. |
| 3 | Weaker clues: field type, item name, `name`/`id`, the script used in the placeholder example | `type="tel"`, 郵便番号, `name="zip"`, `placeholder="ヤマダ タロウ"` | Used only if the value itself looks right (for example, a phone field that contains nothing but digits and hyphens) |
| – | Nothing above applies | お名前, 備考 | Not changed |

The note next to a field is collected carefully: the search widens from the field outward and stops before it would include the description of a different field. Split fields such as `[123] - [4567]` or `セイ [   ] メイ [   ]` are treated as one item.

### Conversions

| Kind | What it does | Example |
|---|---|---|
| Half-width | Full-width letters, digits, symbols and spaces become half-width. Hyphen-like characters become `-`. Kana and kanji are untouched. | `ＡＢＣ　１２３－４５６７` → `ABC 123-4567` |
| Full-width | Half-width letters, digits, symbols, spaces and half-width kana become full-width. | `1-2-3 ｻﾝﾌﾟﾙﾋﾞﾙ` → `１－２－３　サンプルビル` |
| Katakana | Hiragana and half-width kana become full-width katakana. Spaces become full-width. | `やまだ たろう` → `ヤマダ　タロウ` |
| Hiragana | Katakana (full or half-width) becomes hiragana. Spaces become full-width. | `ヤマダ タロウ` → `やまだ　たろう` |
| Half-width katakana | Hiragana and katakana become half-width katakana. Letters, digits and spaces become half-width. | `ヤマダ　タロウ` → `ﾔﾏﾀﾞ ﾀﾛｳ` |
| Full-width kana (automatic only) | Only half-width kana becomes full-width. Used when a form says just "no half-width katakana". | `ｻﾝﾌﾟﾙ商事 ABC` → `サンプル商事 ABC` |

## Design decisions

- **Convert, do not fill.** The extension stores no names, addresses or profiles. It only changes the *kind* of the characters that are already in a field. That keeps it free of personal data, and different from autofill tools.
- **When unsure, do nothing.** A wrong conversion in a name or address field is worse than no conversion, so weak clues are accepted only when the value itself agrees with them, and conflicting clues cancel each other. The manual menu covers the rest.
- **`activeTab` instead of a content script.** A content script would run on every site and need permanent access to all pages, including everything you type. With `activeTab`, the code enters a page only at the moment you ask.
- **Pure functions for the hard part.** Character conversion and guessing take plain strings and return plain values. They need no browser, so the tests can cover many cases quickly.
- **Native setter plus events.** React replaces the `value` property of an input to track changes. The extension calls the browser's original setter and then dispatches `input` and `change`, which is what the frameworks listen for.
- **Undo data lives in the page's memory only.** The old values are kept in the injected script, not in extension storage. Reloading the page clears them.
- **`textContent`, never `innerHTML`.** Field labels and values come from a web page, so the popup inserts them as plain text and they cannot be interpreted as HTML.
- **No build step, no dependencies.** Plain JavaScript, HTML, and CSS. What is in the repository is exactly what runs.

## Permissions

| Permission | Why it is needed |
|---|---|
| `activeTab` | Temporary access to the current tab, only when you click the icon or the right-click menu. |
| `scripting` | Send `convert.js`, `detect.js` and `page.js` into that tab and run them. |
| `contextMenus` | Add the "convert this field" items to the right-click menu of text fields. |

The extension requests no host permissions and has no content scripts, so it has no standing access to any website. It does not use `storage`.

## Privacy

- The extension collects no personal data and has no analytics.
- It makes no network requests of its own.
- It reads the text fields of a page only when you click the fix button or a conversion menu item, and only in that tab.
- Password inputs are never read. Fields that look like a PIN or a security code are never changed.
- The values before conversion are kept in the page's memory so that you can undo. They are shown in the popup, and they are gone when the page is reloaded or closed. Nothing is written to disk or synced.

The full policy is in [PRIVACY.md](PRIVACY.md).

## Development

No install step is needed. The tests use only what ships with Node.js (version 18 or later).

```bash
node --test
```

The tests cover character conversion (voiced half-width kana, long-vowel marks, symbols, mixed strings, idempotence), the guessing rules (stated rules, prohibitions, English notes, conflicts, weak clues, `pattern`, sensitive fields, fields with no clue), script injection per frame, the right-click menu, consistency between the two locale files, the manifest, and a check that the source contains no code for storage, network access, form submission or `innerHTML`.

To check the conversion on the sample form in a real browser, open `demo/form.html#check`. The page loads the same three files the extension injects, runs one "fix", and compares every field with the expected value. On macOS, from the command line:

```bash
"/Applications/Google Chrome.app/Contents/MacOS/Google Chrome" --headless=new --virtual-time-budget=5000 --dump-dom "file://$PWD/demo/form.html#check" | grep -o "ALL PASSED ([0-9]* checks)"
```

What has been checked so far:

| Check | How |
|---|---|
| Logic and configuration | 33 automated tests |
| Conversion on a form | The sample form in headless Chrome 158: 65 checks. 15 fields must change, 9 must not (password, PIN, read-only, hidden, free text, conflicting or ambiguous hints). Also undo, manual conversion, and that the form is never submitted. |
| Framework compatibility | A field in the sample form that tracks its value the way React does, and a one-off run against real React 18.3.1 controlled inputs (state followed both the conversion and the undo) |
| Popup UI | Rendered with a mocked `chrome` API: fixed, nothing to fix, error, undo and initial states, in both themes and both languages |
| Manifest | Accepted by Chrome 158 when packing the extension |
| Real extension APIs | A copy with an all-sites permission added for the test, loaded into Chrome 158 through the DevTools protocol: install, the six menu items, injection into a page with a same-site and a cross-site frame, a second run without double injection, undo, the right-click handler, the refusal on `chrome://` pages, and the real popup page |
| By hand in a normal Chrome window | **Not yet.** The temporary access that a real click grants (`activeTab`), and real websites, have not been tested. |

To build a ZIP for the Chrome Web Store (only the files the extension needs at run time):

```bash
mkdir -p dist && zip -r dist/japan-form-helper-0.1.0.zip manifest.json background.js shared.js convert.js detect.js page.js popup.html popup.js popup.css _locales icons
```

To regenerate the icons:

```bash
python3 tools/make_icons.py
```

## Known limitations

- **Guessing is a heuristic.** Unusual wording, or a note placed far from its field, may not be understood. Such fields are left alone; convert them by hand.
- **It cannot know a site's exact rules.** For example, the full-width hyphen it writes is `－` (U+FF0D), while a few sites insist on `ー` or `−`. Check the list of changes, and undo if needed.
- **No transliteration.** It does not turn romaji (`Yamada`) or kanji (`山田`) into kana.
- **Frames from another site are out of reach.** According to Chrome's documentation, `activeTab` covers only the site in the address bar, so a form embedded from a different site (some payment forms) is not converted. Frames from the same site are.
- **Only plain text fields.** `<input>` and `<textarea>` are supported. Rich text editors are not.
- **Some sites re-check a field only when you leave it.** If an error message stays after the fix, click into the field and out again.
- **Local files need a switch.** For `file://` pages, turn on "Allow access to file URLs" in the extension's details.
- **Undo does not survive a reload.**

## Similar tools

As of December 2026 I found three kinds of existing extensions. This list comes from a short search, not a full survey.

| Kind | Examples | How this extension differs |
|---|---|---|
| Convert the selected text or the focused field from the right-click menu; you choose the type | 全角半角変換, Katai, TextWidth Converter | This extension has a manual menu too, but its main job is to read each field's rule and fix the whole form at once. |
| Convert as you type | ZENKAKU HANKAKU Converter | This extension runs only when you click, converts what is already there, and can undo. |
| Convert full-width letters in the text you read on a page | goodbye "Zenkaku" | That is for reading. This is for filling in forms. |

I did not find one that guesses the wanted type per field, converts the form in one click, and lists the changes with undo.

Autofill extensions solve a different problem: they store your name and address and type them for you. This one stores nothing.

## Roadmap

- Check on real sites, then a Chrome Web Store release
- A keyboard shortcut for the fix button
- Romaji to katakana for name-reading fields
- A hosted copy of the sample form, so trying the extension needs no file access switch

## License

[MIT](LICENSE)
