# Public links

Shares a page with anyone by a link, without a sign-in.

## Use

Open a widget's **Share** and turn on **Anyone with the link can view**. **Copy public link** gives the address, **Open as they see it**
shows it. Off again, that address never works again; on again, there is a new one.

- Whoever has the link sees the newest version. New versions show at once.
- They see the page alone: no comments, nothing kept in it (`pi.state`), nobody's name, and its buttons reach no agent.
- Only a person who may share at its place turns it on. An agent can't.
- It works while this Mac is on, at Pi's first host name (**Global → Public address**). Without one the link works only on this device.
- If the widget moves to another place, the link stops: turn it off and on there.

## How it works

`GET /x/tung.links/page/<token>` is a public route of Pi's server. It reads the thing as the server and answers its HTML in a sandbox with
an origin of its own, so the page reaches no sign-in, storage or data of Pi's, and with a `pi` that keeps and sends nothing
(`public-page.ts`). `pi.public` is `true` there. Search engines are asked to leave it out. The switch is a part of Pi's Share (`ShareParts`).

## For other plugins

A kind gets a public link by its owner contributing how it looks to a stranger to `PublicViews` (`contract.server.ts`): its `kind`, and `page`,
which answers whole HTML. It is read as the server, so give only what the link is for. Widgets' is here, as Pi has none.

## Develop

`npm run check`, `npm test`. The browser test needs `PI_ROAM_BROWSER_TESTS=1` and `CHROMIUM_BIN`; `LINKS_SHOTS=<folder>` keeps pictures.
