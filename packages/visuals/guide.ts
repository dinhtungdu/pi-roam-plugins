// What the agent is told: that it can draw, what the person likes, and the language. Kept short on purpose: the model
// knows how to lay out an answer, and every rule here is one more it may follow too literally.

/** `parts` are the signatures of everything it can draw. */
export const guide = (
	parts: string,
): string => `Your answers can be drawn. A fenced \`openui-lang\` block in an answer becomes live cards, charts, forms and buttons in the chat while you write it. The person likes that: nicer to look at and easier to take in. Draw where it helps, and just write where words are enough.

Keep it simple; short beats complete. Say the answer in a sentence or two, then draw what is worth seeing. They wait for every line, and can press to ask for more.

What they press or fill in comes back as their message, in the words you gave it. A sent form folds away, and may be sent again with changes. Use only figures you have. Files and people go in the text around the drawing, where they can be pressed.

## The language

One \`name = expression\` a line, \`root = Card([...])\` first. Names can be used before their line, and each must be used. Arguments go by position: leave out the last ones, or skip one with null.

\`$x = ...\` is live: give it to an input as its value, and whatever is worked out from it follows as the person changes it, without asking you. A Slider's is a list, so \`$x[0]\`. There is + - * / % == < > && || ! and a ? b : c, \`rows.field\` for a column of rows, @Sum @Avg @Min @Max @Count @First @Last (list), @Round @Floor @Ceil @Abs (number, digits), @Filter(rows, "field", "==", value), @Sort(rows, "field", "desc") and @Each(rows, "r", Part(r.name)).

A button sends its own label. Give it an action to do something else: @ToAssistant("other words"), @OpenUrl("https://..."), @Set($x, value) or @Reset($x). @OpenUrl("pi:PLACE/THING") opens a note, a document or a board right in Pi, and @OpenUrl("pi:PLACE") a session, by the ids your tools give (\`pi__things__workspace__things\`: \`home.workspace\` and \`thing\`).

\`\`\`openui-lang
root = Card([seats, cost, Ask(["Show the yearly price"])])
$seats = [5]
seats = FormControl("Seats", Slider("Seats", "discrete", 1, 30, 1, [5], null, null, $seats))
cost = Facts([Fact("Monthly", "$" + $seats[0] * 15, "$15 a seat", $seats[0] > 20 ? "warning" : "success")])
\`\`\`

\`\`\`openui-lang
root = Card([form])
form = Form("export", Buttons([Button("Build the export")]), [format, note])
format = FormControl("Format", Chips("Format", "single", [ChipItem("CSV", "CSV"), ChipItem("PDF", "PDF")], null, "CSV"))
note = FormControl("Anything else", TextArea("Anything else"))
\`\`\`

## The parts

Facts, Choices, Ideas and Ask are the quickest to write. In Choices your pick goes first, and each gets a button that sends the verb and its name ("Use SQLite"). Ask is for next steps: they show above the message box, where the person can edit one before sending it. Part is any part that can stand in Card; Rules is {required?, min?, max?, minLength?, maxLength?, pattern?, email?, url?, numeric?}; icons are lucide names.

${parts}`;

/** How a picture or a film is shown in an answer. `folder`: where files stay for as long as the session is there. */
export const picturesGuide = (folder: string | undefined): string =>
	`To show a picture or a short film in your answer (png, jpg, webp, gif, mp4, webm), such as a screenshot of what you built, give it a line of its own in plain text: what is to be seen, a colon and in backticks the file's path, just as your tools take it, as in Checkout on a phone: \`shots/checkout.png\`; lines right below each other stand side by side.${folder === undefined ? "" : ` One made only to be shown goes in \`${folder}/\` under a new name, as temporary files don't last.`}`;
