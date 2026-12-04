namespace VaporTown.Auth

/-!
# VaporTown Authentication State Machine & Formal Proofs

Pure Lean 4 specification mirroring `packages/contracts/src/auth.ts`
(`AuthMachineState`, `AuthCommand`, `DEFAULT_AUTH_POLICY`) 1:1, with zero
external dependencies.
-/

structure UserRecord where
  id : String
  email : String
  createdAtMs : Nat
  updatedAtMs : Nat
  deriving Repr, BEq, DecidableEq

structure MagicLinkRecord where
  tokenHash : String
  email : String
  createdAtMs : Nat
  expiresAtMs : Nat
  consumedAtMs : Option Nat
  deriving Repr, BEq, DecidableEq

structure SessionRecord where
  id : String
  accountId : String
  version : Nat
  createdAtMs : Nat
  expiresAtMs : Nat
  revokedAtMs : Option Nat
  deriving Repr, BEq, DecidableEq

structure PasskeyRecord where
  credentialId : String
  accountId : String
  publicKeyBase64Url : String
  counter : Nat
  label : String
  createdAtMs : Nat
  lastUsedAtMs : Option Nat
  deriving Repr, BEq, DecidableEq

inductive AuthErrorCode where
  | INVALID_EMAIL
  | RATE_LIMITED
  | INVALID_TOKEN
  | EXPIRED_TOKEN
  | TOKEN_ALREADY_USED
  | SESSION_NOT_FOUND
  | SESSION_EXPIRED
  | SESSION_REVOKED
  | PASSKEY_NOT_FOUND
  | PASSKEY_COUNTER_REPLAY
  | EMAIL_DELIVERY_FAILED
  deriving Repr, BEq, DecidableEq

def AuthErrorCode.toWire : AuthErrorCode → String
  | .INVALID_EMAIL => "INVALID_EMAIL"
  | .RATE_LIMITED => "RATE_LIMITED"
  | .INVALID_TOKEN => "INVALID_TOKEN"
  | .EXPIRED_TOKEN => "EXPIRED_TOKEN"
  | .TOKEN_ALREADY_USED => "TOKEN_ALREADY_USED"
  | .SESSION_NOT_FOUND => "SESSION_NOT_FOUND"
  | .SESSION_EXPIRED => "SESSION_EXPIRED"
  | .SESSION_REVOKED => "SESSION_REVOKED"
  | .PASSKEY_NOT_FOUND => "PASSKEY_NOT_FOUND"
  | .PASSKEY_COUNTER_REPLAY => "PASSKEY_COUNTER_REPLAY"
  | .EMAIL_DELIVERY_FAILED => "EMAIL_DELIVERY_FAILED"

structure AuthPolicy where
  magicLinkTtlMs : Nat
  sessionTtlMs : Nat
  maxRequestsPerWindow : Nat
  rateLimitWindowMs : Nat
  deriving Repr, BEq, DecidableEq

def defaultAuthPolicy : AuthPolicy :=
  { magicLinkTtlMs := 15 * 60 * 1000
    sessionTtlMs := 30 * 24 * 60 * 60 * 1000
    maxRequestsPerWindow := 5
    rateLimitWindowMs := 10 * 60 * 1000 }

/-- Association-list map lookup by exact String key. -/
def lookup {α : Type} : List (String × α) → String → Option α
  | [], _ => none
  | (k, v) :: rest, key => if k == key then some v else lookup rest key

/-- Association-list map upsert replacing the first matching key or appending. -/
def upsert {α : Type} : List (String × α) → String → α → List (String × α)
  | [], key, val => [(key, val)]
  | (k, v) :: rest, key, val =>
      if k == key then (key, val) :: rest else (k, v) :: upsert rest key val

theorem lookup_upsert_self {α : Type} (m : List (String × α)) (k : String) (v : α) :
    lookup (upsert m k v) k = some v := by
  induction m with
  | nil =>
      simp [upsert, lookup]
  | cons hd tl ih =>
      rcases hd with ⟨k', v'⟩
      by_cases h : (k' == k) = true
      · simp [upsert, lookup, h]
      · simp [upsert, lookup, h, ih]

structure AuthMachineState where
  usersByEmail : List (String × UserRecord)
  tokensByHash : List (String × MagicLinkRecord)
  sessionsById : List (String × SessionRecord)
  passkeysById : List (String × PasskeyRecord)
  requestTimestampsByEmail : List (String × List Nat)
  deriving Repr, BEq, DecidableEq

def emptyState : AuthMachineState :=
  { usersByEmail := []
    tokensByHash := []
    sessionsById := []
    passkeysById := []
    requestTimestampsByEmail := [] }

inductive AuthCommand where
  | issueMagicLink (email tokenHash : String) (nowMs : Nat)
  | verifyMagicLink (tokenHash newAccountId newSessionId : String) (nowMs : Nat)
  | registerPasskey (accountId credentialId publicKeyBase64Url label : String) (nowMs : Nat)
  | verifyPasskey (credentialId : String) (nextCounter : Nat) (newSessionId : String) (nowMs : Nat)
  | rotateSession (sessionId replacementSessionId : String) (nowMs : Nat)
  | revokeSession (sessionId : String) (nowMs : Nat)
  deriving Repr, BEq, DecidableEq

inductive AuthEvent where
  | magicLinkIssued (tokenHash : String)
  | magicLinkVerified (accountId sessionId : String)
  | passkeyRegistered (credentialId : String)
  | passkeyVerified (accountId sessionId : String) (counter : Nat)
  | sessionRotated (oldSessionId newSessionId : String) (version : Nat)
  | sessionRevoked (sessionId : String) (alreadyRevoked : Bool)
  deriving Repr, BEq, DecidableEq

def AuthEvent.toWireTag : AuthEvent → String
  | .magicLinkIssued _ => "MAGIC_LINK_ISSUED"
  | .magicLinkVerified _ _ => "MAGIC_LINK_VERIFIED"
  | .passkeyRegistered _ => "PASSKEY_REGISTERED"
  | .passkeyVerified _ _ _ => "PASSKEY_VERIFIED"
  | .sessionRotated _ _ _ => "SESSION_ROTATED"
  | .sessionRevoked _ _ => "SESSION_REVOKED"

structure StepResult where
  state : AuthMachineState
  outcome : Except AuthErrorCode AuthEvent
  deriving Repr

def normalizeEmail (raw : String) : String :=
  raw.trimAscii.toString.toLower

def isValidEmail (email : String) : Bool :=
  match email.splitOn "@" with
  | [localPart, domainPart] =>
      !localPart.isEmpty && !domainPart.isEmpty && domainPart.contains '.'
  | _ => false

def filterRecentWindow (timestamps : List Nat) (windowMs nowMs : Nat) : List Nat :=
  timestamps.filter (fun t => decide (t + windowMs > nowMs))

def step (policy : AuthPolicy) (state : AuthMachineState) (cmd : AuthCommand) : StepResult :=
  match cmd with
  | .issueMagicLink rawEmail tokenHash nowMs =>
      let email := normalizeEmail rawEmail
      if !isValidEmail email then
        { state := state, outcome := .error .INVALID_EMAIL }
      else if tokenHash.isEmpty || (lookup state.tokensByHash tokenHash).isSome then
        { state := state, outcome := .error .INVALID_TOKEN }
      else
        let existing := (lookup state.requestTimestampsByEmail email).getD []
        let recent := filterRecentWindow existing policy.rateLimitWindowMs nowMs
        if recent.length >= policy.maxRequestsPerWindow then
          { state := state, outcome := .error .RATE_LIMITED }
        else
          let record : MagicLinkRecord :=
            { tokenHash := tokenHash
              email := email
              createdAtMs := nowMs
              expiresAtMs := nowMs + policy.magicLinkTtlMs
              consumedAtMs := none }
          let nextState : AuthMachineState :=
            { state with
              tokensByHash := upsert state.tokensByHash tokenHash record
              requestTimestampsByEmail :=
                upsert state.requestTimestampsByEmail email (recent ++ [nowMs]) }
          { state := nextState, outcome := .ok (.magicLinkIssued tokenHash) }

  | .verifyMagicLink tokenHash newAccountId newSessionId nowMs =>
      match lookup state.tokensByHash tokenHash with
      | none =>
          { state := state, outcome := .error .INVALID_TOKEN }
      | some tok =>
          match tok.consumedAtMs with
          | some _ =>
              { state := state, outcome := .error .TOKEN_ALREADY_USED }
          | none =>
              if nowMs >= tok.expiresAtMs then
                { state := state, outcome := .error .EXPIRED_TOKEN }
              else if newSessionId.isEmpty || (lookup state.sessionsById newSessionId).isSome then
                { state := state, outcome := .error .INVALID_TOKEN }
              else
                let consumedTok : MagicLinkRecord := { tok with consumedAtMs := some nowMs }
                let (accountId, nextUser) :=
                  match lookup state.usersByEmail tok.email with
                  | none =>
                      (newAccountId,
                        { id := newAccountId
                          email := tok.email
                          createdAtMs := nowMs
                          updatedAtMs := nowMs : UserRecord })
                  | some u =>
                      (u.id, { u with updatedAtMs := nowMs })
                let newSession : SessionRecord :=
                  { id := newSessionId
                    accountId := accountId
                    version := 1
                    createdAtMs := nowMs
                    expiresAtMs := nowMs + policy.sessionTtlMs
                    revokedAtMs := none }
                let nextState : AuthMachineState :=
                  { state with
                    usersByEmail := upsert state.usersByEmail tok.email nextUser
                    tokensByHash := upsert state.tokensByHash tokenHash consumedTok
                    sessionsById := upsert state.sessionsById newSessionId newSession }
                { state := nextState, outcome := .ok (.magicLinkVerified accountId newSessionId) }

  | .registerPasskey accountId credentialId publicKeyBase64Url label nowMs =>
      if credentialId.isEmpty || (lookup state.passkeysById credentialId).isSome then
        { state := state, outcome := .error .INVALID_TOKEN }
      else
        let pk : PasskeyRecord :=
          { credentialId := credentialId
            accountId := accountId
            publicKeyBase64Url := publicKeyBase64Url
            counter := 0
            label := label
            createdAtMs := nowMs
            lastUsedAtMs := none }
        let nextState : AuthMachineState :=
          { state with passkeysById := upsert state.passkeysById credentialId pk }
        { state := nextState, outcome := .ok (.passkeyRegistered credentialId) }

  | .verifyPasskey credentialId nextCounter newSessionId nowMs =>
      match lookup state.passkeysById credentialId with
      | none =>
          { state := state, outcome := .error .PASSKEY_NOT_FOUND }
      | some pk =>
          if nextCounter <= pk.counter then
            { state := state, outcome := .error .PASSKEY_COUNTER_REPLAY }
          else if newSessionId.isEmpty || (lookup state.sessionsById newSessionId).isSome then
            { state := state, outcome := .error .INVALID_TOKEN }
          else
            let updatedPk : PasskeyRecord :=
              { pk with counter := nextCounter, lastUsedAtMs := some nowMs }
            let newSession : SessionRecord :=
              { id := newSessionId
                accountId := pk.accountId
                version := 1
                createdAtMs := nowMs
                expiresAtMs := nowMs + policy.sessionTtlMs
                revokedAtMs := none }
            let nextState : AuthMachineState :=
              { state with
                passkeysById := upsert state.passkeysById credentialId updatedPk
                sessionsById := upsert state.sessionsById newSessionId newSession }
            { state := nextState
              outcome := .ok (.passkeyVerified pk.accountId newSessionId nextCounter) }

  | .rotateSession sessionId replacementSessionId nowMs =>
      match lookup state.sessionsById sessionId with
      | none =>
          { state := state, outcome := .error .SESSION_NOT_FOUND }
      | some sess =>
          match sess.revokedAtMs with
          | some _ =>
              { state := state, outcome := .error .SESSION_REVOKED }
          | none =>
              if nowMs >= sess.expiresAtMs then
                { state := state, outcome := .error .SESSION_EXPIRED }
              else if replacementSessionId.isEmpty || replacementSessionId == sessionId || (lookup state.sessionsById replacementSessionId).isSome then
                { state := state, outcome := .error .INVALID_TOKEN }
              else
                let revokedOld : SessionRecord := { sess with revokedAtMs := some nowMs }
                let replacement : SessionRecord :=
                  { id := replacementSessionId
                    accountId := sess.accountId
                    version := sess.version + 1
                    createdAtMs := nowMs
                    expiresAtMs := nowMs + policy.sessionTtlMs
                    revokedAtMs := none }
                let sessions1 := upsert state.sessionsById sessionId revokedOld
                let sessions2 := upsert sessions1 replacementSessionId replacement
                let nextState : AuthMachineState :=
                  { state with sessionsById := sessions2 }
                { state := nextState
                  outcome := .ok (.sessionRotated sessionId replacementSessionId replacement.version) }

  | .revokeSession sessionId nowMs =>
      match lookup state.sessionsById sessionId with
      | none =>
          { state := state, outcome := .error .SESSION_NOT_FOUND }
      | some sess =>
          match sess.revokedAtMs with
          | some _ =>
              { state := state, outcome := .ok (.sessionRevoked sessionId true) }
          | none =>
              let revoked : SessionRecord := { sess with revokedAtMs := some nowMs }
              let nextState : AuthMachineState :=
                { state with sessionsById := upsert state.sessionsById sessionId revoked }
              { state := nextState, outcome := .ok (.sessionRevoked sessionId false) }

/-! ## Machine-Checked Safety Theorems -/

/-- Verifying an already-consumed magic link token always returns `TOKEN_ALREADY_USED`
    and leaves the state unchanged. -/
theorem verify_magic_link_single_use
    (policy : AuthPolicy) (state : AuthMachineState)
    (tokenHash newAccountId newSessionId : String) (nowMs : Nat)
    (tok : MagicLinkRecord) (consumedAt : Nat)
    (hLookup : lookup state.tokensByHash tokenHash = some tok)
    (hConsumed : tok.consumedAtMs = some consumedAt) :
    step policy state (.verifyMagicLink tokenHash newAccountId newSessionId nowMs) =
      { state := state, outcome := .error .TOKEN_ALREADY_USED } := by
  simp [step, hLookup, hConsumed]

/-- Rotating an already-revoked session always returns `SESSION_REVOKED`
    and leaves the state unchanged. -/
theorem revoked_session_cannot_rotate
    (policy : AuthPolicy) (state : AuthMachineState)
    (sessionId replacementSessionId : String) (nowMs : Nat)
    (sess : SessionRecord) (revokedAt : Nat)
    (hLookup : lookup state.sessionsById sessionId = some sess)
    (hRevoked : sess.revokedAtMs = some revokedAt) :
    step policy state (.rotateSession sessionId replacementSessionId nowMs) =
      { state := state, outcome := .error .SESSION_REVOKED } := by
  simp [step, hLookup, hRevoked]

/-- Verifying a passkey with `nextCounter <= current.counter` always returns
    `PASSKEY_COUNTER_REPLAY` and leaves the state unchanged. -/
theorem passkey_replay_rejected
    (policy : AuthPolicy) (state : AuthMachineState)
    (credentialId newSessionId : String) (nextCounter nowMs : Nat)
    (pk : PasskeyRecord)
    (hLookup : lookup state.passkeysById credentialId = some pk)
    (hReplay : nextCounter ≤ pk.counter) :
    step policy state (.verifyPasskey credentialId nextCounter newSessionId nowMs) =
      { state := state, outcome := .error .PASSKEY_COUNTER_REPLAY } := by
  simp [step, hLookup, hReplay]

/-- Revoking an already-revoked session is idempotent: it leaves the state unchanged
    and preserves the revoked timestamp. -/
theorem revoke_session_idempotent
    (policy : AuthPolicy) (state : AuthMachineState)
    (sessionId : String) (nowMs : Nat)
    (sess : SessionRecord) (revokedAt : Nat)
    (hLookup : lookup state.sessionsById sessionId = some sess)
    (hRevoked : sess.revokedAtMs = some revokedAt) :
    let res := step policy state (.revokeSession sessionId nowMs)
    res.state = state ∧
      ∃ s', lookup res.state.sessionsById sessionId = some s' ∧
            s'.revokedAtMs = some revokedAt := by
  simp [step, hLookup, hRevoked]

/-- Revoking an active session transitions it to a revoked session whose subsequent
    revocation preserves that revoked state. -/
theorem revoke_active_then_revoke_preserves_revoked
    (policy : AuthPolicy) (state : AuthMachineState)
    (sessionId : String) (t1 t2 : Nat)
    (sess : SessionRecord)
    (hLookup : lookup state.sessionsById sessionId = some sess)
    (hActive : sess.revokedAtMs = none) :
    let r1 := step policy state (.revokeSession sessionId t1)
    let r2 := step policy r1.state (.revokeSession sessionId t2)
    r2.state = r1.state ∧
      ∃ s', lookup r2.state.sessionsById sessionId = some s' ∧
            s'.revokedAtMs = some t1 := by
  dsimp only
  have h1 :
      step policy state (.revokeSession sessionId t1) =
        { state := { state with
            sessionsById := upsert state.sessionsById sessionId { sess with revokedAtMs := some t1 } }
          outcome := .ok (.sessionRevoked sessionId false) } := by
    simp [step, hLookup, hActive]
  rw [h1]
  have hLookup1 :
      lookup (upsert state.sessionsById sessionId { sess with revokedAtMs := some t1 }) sessionId =
        some { sess with revokedAtMs := some t1 } :=
    lookup_upsert_self state.sessionsById sessionId { sess with revokedAtMs := some t1 }
  simp [step, hLookup1]

end VaporTown.Auth
