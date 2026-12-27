// What he asks before he does it, and what he simply does.
import assert from "node:assert/strict";
import { it } from "node:test";
import { asksFirst } from "../asks-first.ts";

const bash = (command: string) => asksFirst("bash", { command });

it("asks before what deletes or reaches people", () => {
	for (const command of [
		"rm -rf notes",
		"cd x && rm a",
		"ls | xargs rm",
		"sudo /bin/rm a",
		"find . -name '*.log' -delete",
		"git reset --hard HEAD~1",
		"git push origin main --force",
		"git -C x clean -fd",
		"sqlite3 a.db 'DELETE FROM users'",
		"gh pr comment 4 -b hi",
		`osascript -e 'tell application "Messages" to send "hi"'`,
	])
		assert.equal(bash(command), command);
	assert.match(asksFirst("pi__things__workspace__remove", { workspace: "w" }) ?? "", /^Remove: /);
});

it("does the rest", () => {
	for (const command of [
		"ls",
		"npm run format",
		"git push origin main",
		"grep -rn 'rm ' src",
		"echo mail",
		"cat form.ts",
		"gh pr view 4",
	])
		assert.equal(bash(command), undefined, command);
	for (const tool of [
		"pi__things__workspace__archive",
		"pi__sessions__session__make",
		"badlogic__automation__tools__remove",
	])
		assert.equal(asksFirst(tool, {}), undefined);
});
