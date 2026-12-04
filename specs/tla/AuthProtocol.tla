---------------------------- MODULE AuthProtocol ----------------------------
(***************************************************************************)
(* Formal TLA+ specification of the VaporTown authentication protocol.     *)
(* Mirrors packages/contracts/src/auth.ts (AuthMachineState, AuthCommand,  *)
(* and DEFAULT_AUTH_POLICY) 1:1.                                           *)
(*                                                                         *)
(* Models:                                                                 *)
(*  - Magic Link issuance with sliding-window rate limiting and TTL        *)
(*  - Atomic Magic Link consumption (single-use + expiry check)            *)
(*  - Session creation, atomic rotation, and idempotent revocation         *)
(*  - Passkey registration and strictly increasing counter replay guard    *)
(***************************************************************************)

EXTENDS Naturals, Sequences, FiniteSets

CONSTANTS
  Emails,
  Tokens,
  Accounts,
  Sessions,
  Credentials,
  MagicLinkTtlMs,
  SessionTtlMs,
  MaxRequestsPerWindow,
  RateLimitWindowMs,
  MaxTime,
  MaxCounter,
  NONE

ASSUME MagicLinkTtlMs \in Nat /\ MagicLinkTtlMs > 0
ASSUME SessionTtlMs \in Nat /\ SessionTtlMs > 0
ASSUME MaxRequestsPerWindow \in Nat /\ MaxRequestsPerWindow > 0
ASSUME RateLimitWindowMs \in Nat /\ RateLimitWindowMs > 0
ASSUME MaxTime \in Nat
ASSUME MaxCounter \in Nat

VARIABLES
  now,              \* Current logical timestamp (ms)
  users,            \* [Emails -> UserRecord \cup {NONE}]
  tokens,           \* [Tokens -> MagicLinkRecord \cup {NONE}]
  sessions,         \* [Sessions -> SessionRecord \cup {NONE}]
  passkeys,         \* [Credentials -> PasskeyRecord \cup {NONE}]
  requestLog,       \* [Emails -> Seq(0..MaxTime)]
  activeSessions,   \* SUBSET Sessions (unrevoked and unexpired at current `now`)
  consumeCount,     \* [Tokens -> 0..2] history counter for single-use invariant
  rotateCount,      \* [Sessions -> 0..2] history counter for rotation invariant
  revokedRotated,   \* BOOLEAN ghost flag: true if a revoked session ever rotated
  prevCounter       \* [Credentials -> 0..MaxCounter] monotonic counter floor

vars == <<now, users, tokens, sessions, passkeys, requestLog,
          activeSessions, consumeCount, rotateCount, revokedRotated, prevCounter>>

TimeDomain == 0..MaxTime
ExpiryDomain == 0..(MaxTime + SessionTtlMs + MagicLinkTtlMs)
CounterDomain == 0..MaxCounter
VersionDomain == 1..(Cardinality(Sessions) + 1)

IsOptTime(v) == v = NONE \/ v \in TimeDomain

IsUserRecord(r) ==
  /\ r.id \in Accounts
  /\ r.email \in Emails
  /\ r.createdAtMs \in TimeDomain
  /\ r.updatedAtMs \in TimeDomain

IsMagicLinkRecord(r) ==
  /\ r.tokenHash \in Tokens
  /\ r.email \in Emails
  /\ r.createdAtMs \in TimeDomain
  /\ r.expiresAtMs \in ExpiryDomain
  /\ IsOptTime(r.consumedAtMs)

IsSessionRecord(r) ==
  /\ r.id \in Sessions
  /\ r.accountId \in Accounts
  /\ r.version \in VersionDomain
  /\ r.createdAtMs \in TimeDomain
  /\ r.expiresAtMs \in ExpiryDomain
  /\ IsOptTime(r.revokedAtMs)

IsPasskeyRecord(r) ==
  /\ r.credentialId \in Credentials
  /\ r.accountId \in Accounts
  /\ r.counter \in CounterDomain
  /\ r.createdAtMs \in TimeDomain
  /\ IsOptTime(r.lastUsedAtMs)

\* Filter a timestamp sequence to entries strictly inside the active rate-limit window.
RECURSIVE FilterWindow(_, _)
FilterWindow(seq, tNow) ==
  IF seq = <<>> THEN <<>>
  ELSE LET h == Head(seq)
           rest == FilterWindow(Tail(seq), tNow)
       IN IF h + RateLimitWindowMs > tNow THEN <<h>> \o rest ELSE rest

Init ==
  /\ now = 0
  /\ users = [e \in Emails |-> NONE]
  /\ tokens = [t \in Tokens |-> NONE]
  /\ sessions = [s \in Sessions |-> NONE]
  /\ passkeys = [c \in Credentials |-> NONE]
  /\ requestLog = [e \in Emails |-> <<>>]
  /\ activeSessions = {}
  /\ consumeCount = [t \in Tokens |-> 0]
  /\ rotateCount = [s \in Sessions |-> 0]
  /\ revokedRotated = FALSE
  /\ prevCounter = [c \in Credentials |-> 0]

\* Advance logical clock by 1ms and expire sessions whose TTL has elapsed.
Tick ==
  /\ now < MaxTime
  /\ LET nextNow == now + 1
     IN /\ now' = nextNow
        /\ activeSessions' =
             {s \in activeSessions :
                sessions[s] /= NONE /\
                sessions[s].revokedAtMs = NONE /\
                nextNow < sessions[s].expiresAtMs}
        /\ UNCHANGED <<users, tokens, sessions, passkeys, requestLog,
                       consumeCount, rotateCount, revokedRotated, prevCounter>>

\* Command: IssueMagicLink(email, tokenHash, now)
IssueMagicLink(email, tokenHash) ==
  /\ tokens[tokenHash] = NONE
  /\ LET recent == FilterWindow(requestLog[email], now)
     IN /\ Len(recent) < MaxRequestsPerWindow
        /\ tokens' = [tokens EXCEPT ![tokenHash] =
             [tokenHash |-> tokenHash,
              email |-> email,
              createdAtMs |-> now,
              expiresAtMs |-> now + MagicLinkTtlMs,
              consumedAtMs |-> NONE]]
        /\ requestLog' = [requestLog EXCEPT ![email] = Append(recent, now)]
        /\ UNCHANGED <<now, users, sessions, passkeys, activeSessions,
                       consumeCount, rotateCount, revokedRotated, prevCounter>>

\* Command: VerifyMagicLink(tokenHash, newAccountId, newSessionId, now)
VerifyMagicLink(tokenHash, newAccountId, newSessionId) ==
  /\ tokens[tokenHash] /= NONE
  /\ tokens[tokenHash].consumedAtMs = NONE
  /\ now < tokens[tokenHash].expiresAtMs
  /\ sessions[newSessionId] = NONE
  /\ LET tok == tokens[tokenHash]
         email == tok.email
         existingUser == users[email]
         accountId == IF existingUser = NONE THEN newAccountId ELSE existingUser.id
         nextUser ==
           IF existingUser = NONE
           THEN [id |-> newAccountId, email |-> email, createdAtMs |-> now, updatedAtMs |-> now]
           ELSE [existingUser EXCEPT !.updatedAtMs = now]
     IN /\ tokens' = [tokens EXCEPT ![tokenHash].consumedAtMs = now]
        /\ consumeCount' = [consumeCount EXCEPT ![tokenHash] = @ + 1]
        /\ users' = [users EXCEPT ![email] = nextUser]
        /\ sessions' = [sessions EXCEPT ![newSessionId] =
             [id |-> newSessionId,
              accountId |-> accountId,
              version |-> 1,
              createdAtMs |-> now,
              expiresAtMs |-> now + SessionTtlMs,
              revokedAtMs |-> NONE]]
        /\ activeSessions' = activeSessions \cup {newSessionId}
        /\ UNCHANGED <<now, passkeys, requestLog, rotateCount, revokedRotated, prevCounter>>

\* Command: RegisterPasskey(accountId, credentialId, now)
RegisterPasskey(accountId, credId) ==
  /\ passkeys[credId] = NONE
  /\ passkeys' = [passkeys EXCEPT ![credId] =
       [credentialId |-> credId,
        accountId |-> accountId,
        counter |-> 0,
        createdAtMs |-> now,
        lastUsedAtMs |-> NONE]]
  /\ prevCounter' = [prevCounter EXCEPT ![credId] = 0]
  /\ UNCHANGED <<now, users, tokens, sessions, requestLog, activeSessions,
                 consumeCount, rotateCount, revokedRotated>>

\* Command: VerifyPasskey(credentialId, nextCounter, newSessionId, now)
VerifyPasskey(credId, nextCounter, newSessionId) ==
  /\ passkeys[credId] /= NONE
  /\ nextCounter > passkeys[credId].counter
  /\ sessions[newSessionId] = NONE
  /\ LET pk == passkeys[credId]
     IN /\ prevCounter' = [prevCounter EXCEPT ![credId] = pk.counter]
        /\ passkeys' = [passkeys EXCEPT ![credId] =
             [pk EXCEPT !.counter = nextCounter, !.lastUsedAtMs = now]]
        /\ sessions' = [sessions EXCEPT ![newSessionId] =
             [id |-> newSessionId,
              accountId |-> pk.accountId,
              version |-> 1,
              createdAtMs |-> now,
              expiresAtMs |-> now + SessionTtlMs,
              revokedAtMs |-> NONE]]
        /\ activeSessions' = activeSessions \cup {newSessionId}
        /\ UNCHANGED <<now, users, tokens, requestLog, consumeCount, rotateCount, revokedRotated>>

\* Command: RotateSession(sessionId, replacementSessionId, now)
RotateSession(oldSid, newSid) ==
  /\ oldSid /= newSid
  /\ sessions[oldSid] /= NONE
  /\ sessions[oldSid].revokedAtMs = NONE
  /\ now < sessions[oldSid].expiresAtMs
  /\ sessions[newSid] = NONE
  /\ sessions[oldSid].version < Cardinality(Sessions) + 1
  /\ LET oldSess == sessions[oldSid]
     IN /\ revokedRotated' = (revokedRotated \/ (oldSess.revokedAtMs /= NONE))
        /\ rotateCount' = [rotateCount EXCEPT ![oldSid] = @ + 1]
        /\ sessions' = [sessions EXCEPT
             ![oldSid].revokedAtMs = now,
             ![newSid] =
               [id |-> newSid,
                accountId |-> oldSess.accountId,
                version |-> oldSess.version + 1,
                createdAtMs |-> now,
                expiresAtMs |-> now + SessionTtlMs,
                revokedAtMs |-> NONE]]
        /\ activeSessions' = (activeSessions \ {oldSid}) \cup {newSid}
        /\ UNCHANGED <<now, users, tokens, passkeys, requestLog, consumeCount, prevCounter>>

\* Command: RevokeSession(sessionId, now) - idempotent on already-revoked sessions
RevokeSession(sid) ==
  /\ sessions[sid] /= NONE
  /\ LET sess == sessions[sid]
         nextRevokedAt == IF sess.revokedAtMs = NONE THEN now ELSE sess.revokedAtMs
     IN /\ sessions' = [sessions EXCEPT ![sid].revokedAtMs = nextRevokedAt]
        /\ activeSessions' = activeSessions \ {sid}
        /\ UNCHANGED <<now, users, tokens, passkeys, requestLog,
                       consumeCount, rotateCount, revokedRotated, prevCounter>>

Next ==
  \/ Tick
  \/ \E e \in Emails, t \in Tokens : IssueMagicLink(e, t)
  \/ \E t \in Tokens, a \in Accounts, s \in Sessions : VerifyMagicLink(t, a, s)
  \/ \E a \in Accounts, c \in Credentials : RegisterPasskey(a, c)
  \/ \E c \in Credentials, ctr \in CounterDomain, s \in Sessions : VerifyPasskey(c, ctr, s)
  \/ \E s1 \in Sessions, s2 \in Sessions : RotateSession(s1, s2)
  \/ \E s \in Sessions : RevokeSession(s)

Spec == Init /\ [][Next]_vars

-----------------------------------------------------------------------------
(* Safety Invariants *)

TypeOK ==
  /\ now \in TimeDomain
  /\ \A e \in Emails : users[e] = NONE \/ IsUserRecord(users[e])
  /\ \A t \in Tokens : tokens[t] = NONE \/ IsMagicLinkRecord(tokens[t])
  /\ \A s \in Sessions : sessions[s] = NONE \/ IsSessionRecord(sessions[s])
  /\ \A c \in Credentials : passkeys[c] = NONE \/ IsPasskeyRecord(passkeys[c])
  /\ \A e \in Emails :
       /\ requestLog[e] \in Seq(TimeDomain)
       /\ Len(requestLog[e]) <= MaxRequestsPerWindow
  /\ activeSessions \subseteq Sessions
  /\ consumeCount \in [Tokens -> 0..2]
  /\ rotateCount \in [Sessions -> 0..2]
  /\ revokedRotated \in BOOLEAN
  /\ prevCounter \in [Credentials -> CounterDomain]

SingleUseMagicLinks ==
  \A t \in Tokens :
    /\ consumeCount[t] <= 1
    /\ (consumeCount[t] = 1) <=> (tokens[t] /= NONE /\ tokens[t].consumedAtMs /= NONE)

NoExpiredActiveSessions ==
  \A s \in activeSessions :
    /\ sessions[s] /= NONE
    /\ sessions[s].revokedAtMs = NONE
    /\ now < sessions[s].expiresAtMs

RevokedSessionNeverRotates ==
  /\ ~revokedRotated
  /\ \A s \in Sessions : rotateCount[s] <= 1

PasskeyCounterMonotonic ==
  \A c \in Credentials :
    passkeys[c] /= NONE => passkeys[c].counter >= prevCounter[c]

RateLimitBounded ==
  \A e \in Emails :
    Len(FilterWindow(requestLog[e], now)) <= MaxRequestsPerWindow

=============================================================================
