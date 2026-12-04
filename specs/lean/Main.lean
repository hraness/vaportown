import VaporTown.Auth

/-!
# VaporTown Lean 4 Differential Oracle CLI

Reads newline-delimited, tab-separated commands from stdin and prints one
response line per command to stdout so TypeScript property-based tests (PBT)
can run differential checks against the verified Lean 4 state machine.

## Input Wire Format (tab-separated)
- `ISSUE\t<email>\t<tokenHash>\t<nowMs>`
- `VERIFY_ML\t<tokenHash>\t<accountId>\t<sessionId>\t<nowMs>`
- `REG_PK\t<accountId>\t<credId>\t<nowMs>`
- `REG_PK\t<accountId>\t<credId>\t<publicKey>\t<label>\t<nowMs>`
- `VERIFY_PK\t<credId>\t<nextCounter>\t<sessionId>\t<nowMs>`
- `ROTATE\t<oldSessionId>\t<newSessionId>\t<nowMs>`
- `REVOKE\t<sessionId>\t<nowMs>`
- `RESET` (resets state to `emptyState` and prints `OK\tRESET`)

Blank lines and lines starting with `#` are ignored.

## Output Wire Format (tab-separated)
- `OK\t<TAG>`
- `ERR\t<ERROR_CODE>`
-/

open VaporTown.Auth

private def parseNat? (s : String) : Option Nat :=
  s.trimAscii.toString.toNat?

private def parseCommand (line : String) : Except String (Option AuthCommand) := do
  let trimmed := line.trimAscii.toString
  if trimmed.isEmpty || trimmed.startsWith "#" then
    return none
  let parts := line.splitOn "\t"
  match parts with
  | ["ISSUE", email, tokenHash, nowStr] =>
      match parseNat? nowStr with
      | some nowMs => return some (.issueMagicLink email tokenHash nowMs)
      | none => throw "PARSE_ERROR"
  | ["VERIFY_ML", tokenHash, accountId, sessionId, nowStr] =>
      match parseNat? nowStr with
      | some nowMs => return some (.verifyMagicLink tokenHash accountId sessionId nowMs)
      | none => throw "PARSE_ERROR"
  | ["REG_PK", accountId, credId, nowStr] =>
      match parseNat? nowStr with
      | some nowMs => return some (.registerPasskey accountId credId "pk-default" "passkey" nowMs)
      | none => throw "PARSE_ERROR"
  | ["REG_PK", accountId, credId, pubKey, label, nowStr] =>
      match parseNat? nowStr with
      | some nowMs => return some (.registerPasskey accountId credId pubKey label nowMs)
      | none => throw "PARSE_ERROR"
  | ["VERIFY_PK", credId, nextCounterStr, sessionId, nowStr] =>
      match parseNat? nextCounterStr, parseNat? nowStr with
      | some nextCounter, some nowMs =>
          return some (.verifyPasskey credId nextCounter sessionId nowMs)
      | _, _ => throw "PARSE_ERROR"
  | ["ROTATE", oldSessionId, newSessionId, nowStr] =>
      match parseNat? nowStr with
      | some nowMs => return some (.rotateSession oldSessionId newSessionId nowMs)
      | none => throw "PARSE_ERROR"
  | ["REVOKE", sessionId, nowStr] =>
      match parseNat? nowStr with
      | some nowMs => return some (.revokeSession sessionId nowMs)
      | none => throw "PARSE_ERROR"
  | _ => throw "UNKNOWN_COMMAND"

private partial def loop (stdin : IO.FS.Stream) (stdout : IO.FS.Stream)
    (state : AuthMachineState) : IO Unit := do
  let line ← stdin.getLine
  if line.isEmpty then
    return ()
  let stripped := line.dropEndWhile (fun c => c == '\n' || c == '\r') |>.toString
  if stripped.trimAscii.toString == "RESET" then
    stdout.putStrLn "OK\tRESET"
    stdout.flush
    loop stdin stdout emptyState
  else
    match parseCommand stripped with
    | .ok none =>
        loop stdin stdout state
    | .ok (some cmd) =>
        let res := step defaultAuthPolicy state cmd
        match res.outcome with
        | .ok ev =>
            stdout.putStrLn s!"OK\t{ev.toWireTag}"
        | .error code =>
            stdout.putStrLn s!"ERR\t{code.toWire}"
        stdout.flush
        loop stdin stdout res.state
    | .error errTag =>
        stdout.putStrLn s!"ERR\t{errTag}"
        stdout.flush
        loop stdin stdout state

def main : IO Unit := do
  let stdin ← IO.getStdin
  let stdout ← IO.getStdout
  loop stdin stdout emptyState
