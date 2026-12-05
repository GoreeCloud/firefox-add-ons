# GoreeCloud ChatGPT Enhancer

Independent Firefox WebExtension for chatgpt.com. Source candidate 0.2.1; not Mozilla signed or Stable. Firefox 139+.

## Use
Open the Prompts launcher on ChatGPT, toolbar action, or Alt+Shift+G. Search six original starter templates, create and edit prompts, tag and favorite them, fill variables, preview, and insert without sending. Chat tools provide loaded-conversation outline/search, last response copy, plain-text export and composer focus. Settings provide reading controls and JSON backup/replace. Storage is local and not encrypted; no remote extension service, credentials, telemetry or private APIs. Only storage permission and chatgpt.com content script. Private browsing is disabled.

Load manifest.json temporarily via about:debugging#/runtime/this-firefox. Normal persistent installation requires Mozilla signing. Run node --test extensions/chatgpt-enhancer/tests/core.test.cjs from repository root. Use python3 tools/package_extension.py to create an unsigned XPI.

## Provenance
Fresh first-party MIT implementation; historical local firefox-addons checkout was reviewed for product capabilities, but its files and unverified branding artwork were not copied. Existing historical add-on identity is retained as requested product lineage; the storage schema is new, no legacy migration is claimed. Do not install alongside the older same-ID extension without backing up data. No third-party dependencies or assets. See root LICENSE.

## Limitations
Live ChatGPT DOM compatibility, clipboard, reading controls, browser UI accessibility, and signed restart behavior require Firefox acceptance. Loaded messages only, no chat history scraping. Library mutations are serialized by the background event page and stale edits/deletes/replacements are rejected; Firefox multi-tab and restart behavior still require runtime qualification. Libraries exceeding the 1 MiB backup ceiling cannot be created by the mutation path. No formal Glaze UI acceptance or approved icon. No production release.
