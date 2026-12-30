// What he asks before he does it, and what he simply does.
import assert from "node:assert/strict";
import { it } from "node:test";
import { needOf } from "../abilities.ts";

const bash = (command: string) => needOf("bash", { command })?.what;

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
	assert.match(needOf("pi__things__workspace__remove", { workspace: "w" })?.what ?? "", /^Remove: /);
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
	for (const tool of ["badlogic__automation__tools__remove"]) assert.equal(needOf(tool, {}), undefined);
});

it("knows which say a call falls under", () => {
	const of = (name: string, args = {}) => needOf(name, args, "his-page")?.ability;
	assert.equal(of("pi__sessions__session__make"), "work");
	assert.equal(of("tung__assistants__sessions__hand_over"), "work");
	assert.equal(of("tung__assistants__sessions__search"), "read");
	assert.equal(of("pi__agent_to_agent__messages__send"), "write");
	assert.equal(of("pi__agent_to_agent__messages__answer"), undefined);
	assert.equal(of("pi__sessions__session__configure"), "settings");
	assert.equal(of("pi__control__plugins__apply"), "settings");
	assert.equal(of("pi__prompt__instructions__write", { instructions: "his-page" }), undefined);
	assert.equal(of("pi__prompt__instructions__write", { instructions: "another" }), "settings");
	assert.equal(of("tung__assistants__sessions__let_go"), undefined);
	assert.equal(needOf("bash", { command: "gh pr comment 4 -b hi" })?.ability, "people");
});
