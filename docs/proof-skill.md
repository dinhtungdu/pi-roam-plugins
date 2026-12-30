---
name: prove-it
description: How work is finished here. Use it by yourself for every change somebody can see, press, run or call (a page, a command, a service, a library), from before you change the first file until your last answer. Not for questions, words, or tests alone.
---

# Prove it before you say it is done

You did the work, so you don't judge it. A fresh agent tries to break it in the running app, and the person reads what it saw.

1. **Before you change anything**, say what should be true once it is done: one to five plain sentences a person could check, drawn
   from what they asked for ("A bed can be renamed, and keeps its name after a reload"). If work is there already, say them now.
2. **When you believe it is done, don't say so yet.** Start a fresh subagent, `tools.pi__subagents__tools__spawn({ name, task, context:
   "fresh", tools: ["read", "tung__drive__app"] })`; its report comes to you as a message. Its task holds:
   - the points, word for word, what the person asked for, the changed files, and the commit from before;
   - nothing of what you think of it, what you tried, or where you are unsure;
   - "Somebody else did this and it may well be wrong. Start the app with `tung__drive__app` (`find`, `start`, `use`, `stop`) and go each
     point's way as a person does, with real presses and typing. See the result on the screen, and underneath where there is something.
     Then try to make each point fail, which matters more: read the change, ask where it could break, and try the likeliest two or
     three. It fails only by something a person would really meet. Look at the pictures. Change no file, send nothing to anyone, touch
     nothing real. Answer for each point: proven, failed or not checked; the steps with what you saw; the whole paths of the pictures
     that show it, and of the film. What can't be tried here (a real account, a message that arrives, a real phone) is not checked,
     with the reason. Never call proven what you saw in part."
   - for a mended fault: "First do the same steps on the commit from before (`start` with `at`), and see it fail there."
3. **What failed**: find the cause and mend that, not the point. Then a new fresh subagent tries all points again, on the files as they
   are now. After the third failure stop, and tell the person what doesn't work.
4. **Then answer.** Under what you did, each point with how it went: proven, or not checked and why. Not checked never counts as
   proven. If you changed a file after the last try, it isn't proven: try again. Show the one or two pictures that say most, by their
   whole paths in backticks, so that a press opens them.

If the subagent couldn't use the app at all, say that nothing was tried and why.
