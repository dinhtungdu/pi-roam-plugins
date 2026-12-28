# Titles

Gives each session a short title, such as "Safari export bug". Pi's default is the first 100 characters of your first message.

- **After the first answer**, a cheap model writes the title from your message and the answer.
- **After the second answer**, it checks the title once and changes it only if it is wrong or too vague.
- **Names you or the agent chose are never changed.**
- Older sessions get a title after their next answer, if they still have the default name.

## How it works

It uses the cheapest priced model from the session's own provider, so the chat goes to no other company. If there is none, or
the provider has custom settings, it uses the session's model.

- The model reads the first message and the latest turns, up to about 10,000 characters. No tool calls or files.
- That is at most two small requests per session. The cost is added to the session's total.
- The session's agents need the right to rename it. They have it by default (Editor).
- If a request fails, the error goes to the server log and the next answer tries again.
- If the first message is only a picture, the name stays.

To stop it, turn the plugin off on the Plugins page.

## Develop

From the repository's top: `npm install --ignore-scripts`, `npm run format`, `npm run check`, `npm test`.
`TITLES_SHOTS=<folder>` keeps the browser test's screenshots.
