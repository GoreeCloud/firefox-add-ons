# GoreeCloud ChatGPT Enhancer

Independent Firefox WebExtension for chatgpt.com. Source candidate 0.2.4; not Mozilla signed or Stable. Firefox 139+.

## Use
Open the Prompts launcher on ChatGPT, toolbar action, or Alt+Shift+G. Search six original starter templates, create and edit prompts, tag and favorite them, fill variables, preview, and insert without sending. Chat tools provide loaded-conversation outline/search, last response copy, plain-text export and composer focus. Settings provide reading controls and JSON backup/replace. Storage is local and not encrypted; no remote extension service, credentials, telemetry or private APIs. Only storage permission and chatgpt.com content script. Private browsing is disabled.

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
