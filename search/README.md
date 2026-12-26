# GoreeCloud Search: websites you open often

An add-on for Firefox on computers and Android phones, and for browsers built on Firefox such as Zen. It counts on how many days you open a website and tells **your own** [GoreeCloud Search](https://github.com/GoreeCloud/search) the names of those that you open on three different days within 30. Search can then keep a copy of them for you to search.

**Status:** 0.1.1, not signed and not released. Tested in Firefox 159 on Linux with an invented Search. Not yet tried on Android or in Zen.

## What it does with your data

- It counts nothing until you connect it to your Search.
- It keeps names of websites with their last three days, on this device. Never addresses of pages, times or searches.
- Once a day it sends the names opened often to your Search, and to nobody else. Search signs you out after a while; names then wait until you open it again.
- It leaves out private windows, and by their names also banks, health, mail, shopping, dating and adult websites, sign-in pages and very large platforms. Names are all it goes by, so it can miss one. Search shows everything that it added and lets you remove it for good.
- "Forget them" deletes what was counted. Removing the add-on deletes all it keeps.

## Permissions

| Permission | Reason |
| --- | --- |
| `storage` | Keeps the counts on this device. |
| `webNavigation` | Notices that a website was opened. Firefox describes this as access to browser activity. |
| Access to your Search | Asked for when you connect, for that one address. It sends names with your existing sign-in. |
| `history`, optional | Only when you choose "Include the last 30 days" on a computer. Given back right after. |

## Set it up

1. In Search, open "My websites", then "Websites you open often", and turn it on.
2. Install the signed file. On Android: open Settings, About Firefox, tap the logo five times, go back, and choose "Install Extension from File".
3. Enter the address of your Search, sign in there if asked, and press "Connect".

Firefox installs only signed add-ons. Signing needs an account at addons.mozilla.org; a file can be signed for distributing it yourself, without listing it there.

## Development

```
npm test                              # counting and names, needs Node 22 or later
python3 tests/firefox.py firefox      # the whole add-on in a real Firefox, with a temporary profile
python3 pack.py dist                  # one file to have signed
```

`tests/firefox.py` needs `openssl`. `src/names.js` holds the same lists as `webapp/unsuitable.py` in GoreeCloud Search; change both together. There are no dependencies and no build step.
