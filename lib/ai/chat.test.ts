import { expect, it } from "vitest";
import { splitChoices } from "./chat";

it("turns a trailing choices line into buttons", () => {
  expect(splitChoices("Was it hot?\n[[choices: Yes, hot | No | Not sure]]")).toEqual({ text: "Was it hot?", choices: ["Yes, hot", "No", "Not sure"] });
  expect(splitChoices("Plain answer.")).toEqual({ text: "Plain answer.", choices: [] });
});
