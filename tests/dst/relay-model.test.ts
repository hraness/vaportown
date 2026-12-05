import { it } from "node:test";
it("exhaustively checks the bounded relay admission and reconciliation protocol", async () => {
  await import("../../specs/protocols/relay-admission.mjs");
});
