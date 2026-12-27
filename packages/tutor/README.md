# Tutor

A Socratic tutor: topics split into skills, a diagnostic, one question at a time with graded answers, mastery worked out from the evidence, and spaced review.

Open **Tutor** from its tile on Home and press **Set up Tutor** once: it makes a private workspace for your topics and study
sessions. Home has room for one tile beside Coding, and Pi's tour (the `pi.onboarding` plugin, Show me around) comes
first, so the tile shows while the tour is off. The app's address, `/?app=tung.tutor.app`, always works.

Add a topic and press **Begin**: the lesson opens in the app, the chat with the skill map beside it (behind **Skills** on
a phone), and the tutor asks its first question. **Continue** opens the same lesson for six hours after your last answer,
then starts a new one that picks up from the recorded state. **Topics** goes back.

A lesson has no suggested replies (`tung.replies`) until you turn them on there: the answer to the tutor's question is yours to
find.

With [Studio](../studio) on, its Home has your topics: the ones with reviews due, or else the one you studied last (in the last week) as
what comes up today, the others among what you last touched.

Tutor stays out of the Coding app: its sidebar doesn't list the workspace or its lessons.

New sessions need a default model (Settings).

## In your own notes

With the Markup app on the machine, every topic the owner of this Pi studies is also a note in their notes folder. There is
nothing to press: two minutes after your last answer, a keeper of its own, in a background session, brings the note up to
date. The note holds each settled experiment: its code, what it really printed, and what you said about it, word for
word. One open experiment stands at its end. The lesson's chat never mentions it; the topic's page names it, and says when it couldn't be updated.

Write your answer under that question, on any device. Once the note was left alone for 90 seconds, the keeper grades the
answer and goes on in the note, and your next lesson knows of it. What you edit in the note stays as you wrote it.

Each update is a run of your default model.

The skills, levels and answers are also written beside your notes, to `.agents/learning/<note>.json`, so another agent can
go on from them without this plugin. Removing a topic leaves the note and that file.

## How levels work

The agent grades each answer; the plugin works out everything else (`rules.ts`), so levels can't simply be handed out.

- Levels run from 0 (unaware) to 5 (could teach it). The target is 4, or 5 for full mastery.
- The diagnostic places a skill at level 3 at most.
- A level takes two correct answers to questions above it, at least one without help. Level 4 takes two without help;
  level 5 also an edge case and an explanation. A wrong answer starts the count again.
- From level 3, a skill comes back for review after 1, 3, 7, 16, 35, then 90 days. A failed review lowers the level.
- A topic is mastered once every skill passes the final assessment and one problem combining several skills is solved.

A topic keeps its 200 latest answers.

## How it teaches

By experiments, for a project of yours. The tutor shows a few lines of code, you guess what they do, it runs them, and its
question is about the gap. You test your own theory; it neither confirms nor denies it. Say "what if ..." at any time and
it runs that. The next experiment is prepared, and run, in the background after each lesson.

The project is read from the topic's goal or from the "Goal" in your note on it. `teaching.ts` holds the instructions; they
come with every topic, so changing them there changes every topic. A Tutor workspace's own instructions, "How to tutor", only
lead there: write more in them for all its topics.

## Credits

Based on Jane Street's [socratic-tutor skill](https://github.com/janestreet/agent_skills/tree/master/socratic-tutor)
(MIT, see `THIRD_PARTY.md`).

## Develop

A topic is a row like any other, all of it the press, with when it was last studied at its end, the last one first; Begin and Continue are on its page. That is the way through its skills (`skill-path.tsx`); where the learner is on it, `nextSkill` in `rules.ts` alone decides, and the tutor is told the same. The page's one ink button makes a new topic (`topics-screen.tsx`).

From the repository's top: `npm install --ignore-scripts`, then `npm run format`, `npm run check` and `npm test`.
