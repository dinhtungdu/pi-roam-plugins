# Tutor

A Socratic tutor. It splits a topic into skills, finds your level, asks one question at a time, grades your answers and brings skills
back for review.

## Use it

1. Open **Tutor** and press **Set up Tutor** once. This makes a private workspace. New sessions need a default model in Settings.
2. Add a topic and press **Begin**. The lesson opens with the chat and the skill map (behind **Skills** on a phone).
3. **Continue** reopens the same lesson for six hours after your last answer. After that it starts a new one from your saved progress.

Without Studio, Tutor is a tile on Pi's Home (`pi.home`), when that is on. Home has room for one tile beside Coding, and Pi's tour (`pi.onboarding`) comes first, so
turn the tour off to see it. The address `/?app=tung.tutor.app` always works.

- Suggested replies (`tung.replies`) start off in lessons, so you find the answer yourself.
- With [Studio](../studio), Home shows topics with reviews due, or the one you studied last in the past week.
- Coding's sidebar doesn't list the workspace or its lessons.

## In your own notes

If the Markup app is on the machine, each topic the owner of this Pi studies also gets a note in their notes folder. Two minutes after
your last answer, a background session updates it. The note has each finished experiment: the code, what it printed and what you said,
word for word. One open experiment is at the end.

You can answer that one in the note, on any device. After 90 seconds without changes, it is graded and the note goes on. The next lesson
knows about it. Your own edits stay. If an update fails, the topic's page says so. Each update is one run of your default model.

Skills, levels and answers are also saved in `.agents/learning/<note>.json` beside your notes, so other agents can use them. Removing a
topic keeps the note and that file.

## How levels work

The agent only grades answers. The plugin works out the levels (`rules.ts`), so the agent can't just hand them out.

- Levels go from 0 (unaware) to 5 (could teach it). The target is 4, or 5 for full mastery.
- The first test places a skill at level 3 at most.
- A new level takes two correct answers to questions above your level, at least one without help. Level 4 needs two without help. Level
  5 also needs an edge case and an explanation. A wrong answer resets the count.
- From level 3, skills come back after 1, 3, 7, 16, 35, then 90 days. A failed review lowers the level.
- You master a topic when every skill passes the final test and you solve one problem that combines several.

Each topic keeps its latest 200 answers.

## How it teaches

It uses experiments from a project of yours. The tutor shows a few lines of code, you guess what they do, and it runs them. Then it asks
about the gap between your guess and the result. It won't confirm or deny your theory; you test it. Say "what if ..." at any time and it
runs that. The next experiment is prepared in the background after each lesson.

The project comes from the topic's goal, or "Goal" in your note. The instructions are in `teaching.ts` and apply to every topic. To add
your own for all topics, edit "How to tutor" in the Tutor workspace.

## Credits

Based on Jane Street's [socratic-tutor skill](https://github.com/janestreet/agent_skills/tree/master/socratic-tutor)
(MIT, see `THIRD_PARTY.md`).

## Develop

- `topics-screen.tsx` lists the topics, last studied first. The whole row is the press. Its one main button makes a new topic.
- `skill-path.tsx` is a topic's page, with Begin and Continue. `nextSkill` in `rules.ts` alone decides where the learner is, and the
  tutor is told the same.

From the repository's top: `npm install --ignore-scripts`, `npm run format`, `npm run check`, `npm test`.
