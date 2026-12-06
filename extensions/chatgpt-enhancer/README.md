# GoreeCloud ChatGPT Enhancer

Independent Firefox WebExtension for chatgpt.com. Source candidate 0.2.4; not Mozilla signed or Stable. Firefox 139+.

## Use
Open the Prompts launcher on ChatGPT, toolbar action, or Alt+Shift+G. Search the single built-in prompt, create and edit prompts, tag and favorite them, fill variables, preview, and insert without sending. Chat tools provide loaded-conversation outline/search, last response copy, plain-text export and composer focus. Settings provide reading controls and JSON backup/replace. Storage is local and not encrypted; no remote extension service, credentials, telemetry or private APIs. Only storage permission and chatgpt.com content script. Private browsing is disabled.

Load manifest.json temporarily via about:debugging#/runtime/this-firefox. Normal persistent installation requires Mozilla signing. Run node --test extensions/chatgpt-enhancer/tests/core.test.cjs from repository root. Use python3 tools/package_extension.py to create an unsigned XPI.

## Provenance
Fresh first-party MIT implementation; historical local firefox-addons checkout was reviewed for product capabilities, but its files and unverified branding artwork were not copied. Existing historical add-on identity is retained as requested product lineage; the storage schema is new. When the new library is absent, validated historical snippets become the starting library; the first successful edit writes only the new key. Historical settings and drafts remain untouched. Explicit legacy settings backup import is also supported for snippets only; browser upgrade qualification remains pending. Do not install alongside the older same-ID extension without backing up data. No third-party dependencies or assets. See root LICENSE.

## Limitations
Live ChatGPT DOM compatibility, clipboard, reading controls, browser UI accessibility, and signed restart behavior require Firefox acceptance. Loaded messages only, no chat history scraping. Library mutations are serialized by the background event page and stale edits/deletes/replacements are rejected; Controlled two-tab stale-edit protection passed; broader multi-tab stress testing and restart behavior still require qualification. Libraries exceeding the 1 MiB backup ceiling cannot be created by the mutation path. No formal Glaze UI acceptance or approved icon. No production release.

## Controlled Firefox qualification
Run against a fresh isolated profile and loopback-only HTTPS fixture (not a real ChatGPT account):
```sh
python3 tools/package_extension.py
python3 extensions/chatgpt-enhancer/tests/firefox_smoke.py --firefox 'flatpak run org.mozilla.firefox' --workdir "$HOME/.var/app/org.mozilla.firefox/cache" dist/chatgpt-enhancer-0.2.6-unsigned.xpi
```
The work directory must already exist and be accessible to the chosen Firefox binary. For native Firefox, choose a private temporary work directory and use --firefox firefox. The harness installs only the exact temporary XPI, uses a fresh profile, and routes the ChatGPT origin through a loopback CONNECT proxy that rejects other external destinations. No live account data or existing profile is used. On Firefox 161.0.1 (Flatpak), eight checks passed: launch, temporary install, scoped injection, panel, insertion without submission, background write, page reload persistence and two-tab stale-edit rejection. Legacy migration currently has unit evidence, not browser upgrade acceptance. Live site, visual, signing, restart and recovery gates remain open.

## Prompt-library increment
Pin prompts to the top of filtered results, duplicate a prompt as an independent unpinned entry, and merge backups without replacing existing prompts. Exact same-ID matches are skipped; conflicting IDs are assigned new IDs. Older backups default to unpinned. Downgrading to code before 0.2.3 and then editing its library can discard pin metadata; export a backup before downgrade. Search/tag/favorite filters persist during in-page library rerenders. Use the smoke harness with --upgrade to exercise a synthetic historical same-ID extension, a read-only rollback verifier and re-upgrade.

## Browser compatibility and folders
Firefox and Zen share one XPI and add-on ID; each browser profile has independent local storage. Zen 1.25b passed the 0.2.3 controlled 13-check suite. Use the same harness with --firefox "flatpak run app.zen_browser.zen" and --workdir "$HOME/.var/app/app.zen_browser.zen/cache" on the verified laptop. Temporary installation does not require weakening signing checks. Signed persistent distribution is not yet qualified. Version 0.2.4 adds folder paths (up to six levels), hierarchical filtering and backup roundtrip. Folders are derived from prompt assignments; empty folders and bulk folder operations are not supported. Older code may drop folder metadata on write after downgrade; export first.

Controlled 0.2.4 results: Zen 1.25b and Firefox 161.0.1 each completed 14 functional checks with the identical XPI, including nested folder filtering and persistence. A Firefox test profile cleanup race was observed after the functional checks; harness shutdown has been revised. No persistent installation or live-site claim.

## GoreeCloud starter catalog and reading defaults (0.2.5)
Both wide conversation and code wrapping default on; explicit saved off choices are respected. A serialized one-time upgrade removes only exact unmodified prior generic starter records, retains customized or user-created entries, adds 21 GoreeCloud workflows, and records completion with the library write. New prompts remain editable and removable; deleting them does not trigger reseeding. Existing historical snippets are preserved. A migration exceeding limits fails closed rather than discarding user data. Prompts contain no secrets and never auto-submit.

## Launcher reliability (0.2.6)
A new content-script instance replaces stale DOM hosts left by temporary reloads rather than trusting the DOM ID as proof of live listeners. The fixed, pointer-transparent host has an independently clickable circular 52px launcher; the panel receives pointer input while the page remains usable outside it. Native button activation, explicit open/close state, visible focus, reduced motion and an accessible tooltip are supported. Launcher glyph aiPrompt and launcher-specific tokens are derived from the reviewed MIT GoreeCloud/gc-ui revision 0e11c62; full shared UI qualification remains open. After replacing a temporary XPI, reload already-open ChatGPT tabs; the browser does not guarantee reinjection into existing documents. No added permissions.

## Compact workspace (0.2.7)
User screenshots confirm 0.2.6 temporary installation, circular launcher, open panel, pinned prompt and enabled reading preferences in live Zen. The 0.2.7 candidate uses flat list rows, title activation, favorite glyphs and disclosed secondary actions, neutral gc-ui token values, and native modal confirmations inside the extension for delete, merge, replace and append. Append rechecks the composer and its original content after confirmation. Outline supports main and role=main, includes assistant turns by default, and filters hidden and nested duplicate role nodes. No live chat contents were collected. Controlled Zen and Firefox suites passed all 18 functional checks each, including cancel/confirm delete and append, and assistant-only outline. Live 0.2.7 acceptance and signed restart remain pending.

## Conversation compatibility (0.2.8)
Founder screenshots confirm live Zen 0.2.7 compact library, disclosure, favorites and reading settings; outline remains empty on live page. Public issue https://github.com/steipete/oracle/issues/517 (2026-09-25) reports account-specific marker changes. First-party adapter supports older author-role markers, data-turn and modern content-search-unit role suffixes in scoped turn/main regions; groups response segments, excludes hidden/navigation/form candidates, avoids duplicate nested roles. No third-party source copied. Chat tools now include manual refresh, role filters, Markdown text export and copyable counts-only diagnostics. No text, IDs or URLs in diagnostics; no telemetry, credentials or new permissions. Controlled modern/mixed fixture and legacy regressions pass in Zen and Firefox; live signed-in layout remains to be verified. Markdown export formatting is plain text with headings, not full rich-content fidelity; file download acceptance pending.

## Project Instructions editor (0.2.9)
Founder requested more visible editing space. Default-on scoped enhancement recognizes English project-settings/edit-project/instructions dialog titles and a uniquely labeled textarea (or sole editable textarea in a recognized dialog). Native controls and values are preserved; no instruction content is read, stored or sent by this feature. Responsive dialog up to 960px wide, textarea minimum min(460px,48dvh), native vertical resizing, small-window sizing and persistent opt-out. Controlled Zen/Firefox tests verify dynamic opening, original values and maxlength, unrelated field isolation, native Save/Cancel and preference persistence. Actual signed-in Project Settings DOM and manual drag acceptance still pending. This is a layout change, not an instruction length limit increase.

## Project Instructions character counter (0.2.10)
Default-on with the expanded editor: local UTF-16 code-unit count, matching native textarea maxlength semantics. Displays used/limit and remaining or excess, warns within the final 10 percent (up to 800 units), and announces threshold changes accessibly. Uses the requested 8,000 cap or smaller native maxlength. Does not truncate, save, store or transmit instruction content. Counter and its accessible description are removed when the editor is closed or disabled. Controlled Zen and Firefox tests passed boundaries, typing, Unicode, changing native limit, cleanup and all prior regressions. Live 0.2.10 appearance remains to be confirmed.

## Official Prompt Mark (0.2.12)
Founder approved December 5, 2026. Exact revision-pinned central SVG (brand-assets PR #57, head d957cb29c3ca6d2896e2b0f437ed3f7a8826da19) supplies toolbar and add-on manager icons. Approved candidate and master render pixel-identically at 16/32/48/64/128 px. Inherited MIT glyph notice packaged; composite artwork rights remain separately governed. No change to permissions, storage, site behavior or launcher. See icons/PROVENANCE.txt. Native toolbar, live Zen and signing remain separate qualification gates.

## Shortcut delivery (0.2.13 maintenance candidate)
The toolbar and Alt+Shift+G operate on the current ChatGPT page. If the top-frame content script does not acknowledge the command, the toolbar shows an exclamation mark and guidance to check site access and refresh. It no longer silently creates another ChatGPT tab. Open ChatGPT manually when on another website. No new permissions or storage changes. Signed 0.2.12 remains the rollback; 0.2.13 requires fresh qualification and signing before installation.

## Project instruction counter and composer shortcuts

- **Composer dock:** Prompt Mark (Alt+Shift+G) and Temporary Chat (Alt+Shift+L) controls adjacent to a uniquely detected chat composer, with above/below positioning or a safe corner fallback. If no non-overlapping position exists, use toolbar/keyboard.
- **Temporary Chat:** founder clarified that Temporary Chat, not Locked chats, is required and supplied the direct URL https://chatgpt.com/?temporary-chat=true after live Zen 0.2.15 opened an ordinary chat instead. The composer icon, Alt+Shift+L and Chat tools action now open that exact URL in one fresh tab, preserving the original draft. No DOM selector, click, retry loop, automatic submission, changed privacy settings or added permissions. A successful tab creation is only a navigation request; verify the native Temporary Chat indication before sending. Live mode acceptance and signed upgrade remain pending.

## One-click prompt use (0.2.17 candidate)

Select a prompt title to copy the saved text and insert it into the uniquely detected composer in one action. Nonempty drafts are preserved exactly, with two newlines before the prompt; selected text is not replaced. Successful insertion closes the library and focuses the composer. Clipboard failures are explicitly reported without suppressing a safe insertion. Missing, changed or length-limited composers are left untouched; no automatic submission or new permissions. Use More actions → Preview / fill variables to customize placeholders or review before copying and inserting. Direct selection uses the literal saved body, including placeholders. The direct Temporary Chat URL fix is retained.

## Single built-in prompt (0.2.18 candidate)

Founder-approved default title and body are exactly **Continue with advanced autonomy.** Fresh installations seed only that prompt. A serialized, one-time V3 migration removes only exact unmodified historical starter records. The previous autonomy template is shortened when its wording is untouched; its folder, tags, favorite and pin choices are retained. Edited prompts, favorited/pinned historical templates, custom folders, manually created prompts and independent duplicates are preserved. An intentionally deleted default is not re-created in an already initialized library. Historical definitions are retained only as migration comparison data, not offered as new built-ins. Existing storage format, backup and direct one-click insertion remain compatible.

## Project Instructions scope (0.2.21)

Founder withdrew the instruction-revision feature. Removed its UI, formatter, request generation, clipboard handoff, runtime messaging, composer injection and special paste/undo behavior. Only the expanded native editor and advisory character counter remain (8,000 UTF-16 code units or lower native maxlength). Native editing and Save are untouched. The single built-in prompt, one-click copy/append, library storage, and normal Temporary Chat shortcut remain unchanged. Refresh existing ChatGPT tabs after replacing a temporary add-on.

## Prompt editor keyboard focus (0.2.22 candidate)

Editing an existing prompt focuses its body; creating a new prompt focuses its title. Preview focuses the first variable or preview text. Saving and returning to the list focus search. A narrowly scoped early capture guard protects native editing keystrokes in the focused extension text field from the site's type-to-compose handlers without canceling ordinary text editing, Tab or clipboard defaults. Escape closes the panel as before (except during IME composition). The guard does nothing when the page composer or another page control has focus. UI initialization still waits for document readiness. No new permissions or data changes; instruction revision stays removed. Controlled regression uses real untargeted keyboard actions against an early synthetic site listener, not forced focus via ElementSendKeys.
