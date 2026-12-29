# Titles

Says in a few words what the agent's work is: a short title for each session, and a line for each run of steps in a chat.

## Sessions

"Safari export bug" instead of Pi's default, the first 100 characters of your first message.

- **After the first answer**, a cheap model writes the title from your message and the answer.
- **After the second answer**, it checks the title once and changes it only if it is wrong or too vague.
- **Names you or the agent chose are never changed.**
- Older sessions get a title after their next answer, if they still have the default name.

## Runs of steps

"Guard test fails 1 in 10" instead of "Ran 3 commands · 5 steps". As few words as can be understood, whatever the grammar. It is shown in full, over several lines if it needs them. What failed is still said, and a press opens the
steps as before.

- A line is written once the run is over and you see it, then kept. Chats you don't open cost nothing; older chats get theirs when
  you open them. While the agent works, the line shows its current step, as Pi does.
- Up to ten runs share one request. The model reads their thoughts, commands and the ends of the results, about 5,000 characters a run.
- Without a line (no model, a failed request) the row keeps Pi's words.
- At "Answers only", a turn's work is one line, so it is written from the whole turn, with what the agent said along the way.
  A card of its own, such as a widget, splits it in two, each written from its part.
- For Pi's Detail levels 1 to 3. At 3 and 4, thoughts are rows of their own and keep "Thought".

## How it works

It uses the cheapest priced model from the session's own provider, so the chat goes to no other company. If there is none, or
the provider has custom settings, it uses the session's model.

- For a title, the model reads the first message and the latest turns, up to about 10,000 characters. No tool calls or files.
- Titles are at most two small requests per session. The cost is added to the session's total.
- The session's agents need the right to rename it. They have it by default (Editor).
- If a request fails, the error goes to the server log and the next answer tries again.
- If the first message is only a picture, the name stays.

To stop it, turn the plugin off on the Plugins page.

## Develop

From the repository's top: `npm install --ignore-scripts`, `npm run format`, `npm run check`, `npm test`.
`TITLES_SHOTS=<folder>` keeps the browser test's screenshots.
