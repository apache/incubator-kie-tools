/*
 * Licensed to the Apache Software Foundation (ASF) under one
 * or more contributor license agreements.  See the NOTICE file
 * distributed with this work for additional information
 * regarding copyright ownership.  The ASF licenses this file
 * to you under the Apache License, Version 2.0 (the
 * "License"); you may not use this file except in compliance
 * with the License.  You may obtain a copy of the License at
 *
 *   http://www.apache.org/licenses/LICENSE-2.0
 *
 * Unless required by applicable law or agreed to in writing,
 * software distributed under the License is distributed on an
 * "AS IS" BASIS, WITHOUT WARRANTIES OR CONDITIONS OF ANY
 * KIND, either express or implied.  See the License for the
 * specific language governing permissions and limitations
 * under the License.
 */

package org.drools.formatter;

import java.util.ArrayDeque;
import java.util.ArrayList;
import java.util.Deque;
import java.util.List;

import org.antlr.v4.runtime.Token;
import org.drools.drl.parser.antlr4.DRL10Parser;

/**
 * Formats consequences (then blocks): token-level, since the parser keeps them opaque.
 *
 * <p>The DRL parser treats {@code then} blocks as opaque text with individual
 * tokens on a special RHS channel, so formatting works at the token level
 * rather than the CST level:
 * <ul>
 *   <li>{@code emitConsequenceBody} collects visible RHS tokens into
 *       per-statement lists, splitting only at newlines where paren depth is 0
 *       (so continuation lines within expanded calls stay together).</li>
 *   <li>{@code emitRhsStatement} tries the compact (single-line) form first.
 *       If it exceeds {@code options.lineLength()}, it delegates to
 *       {@code rhsEmitExpanded}.</li>
 *   <li>{@code rhsEmitExpanded} uses {@code rhsMarkExpanded} to decide which
 *       {@code (} groups need expansion: any group whose compact rendering
 *       (including trailing {@code );}) would exceed the line limit is marked.
 *       Marked groups get one argument per line with the closing {@code )}
 *       on its own line at the same indent as the opening. Control-flow headers
 *       keep their first operand after {@code (} and their closing {@code )} on
 *       the last line, breaking before top-level {@code &&}/{@code ||} (and
 *       top-level {@code |} in {@code catch} headers) at two indent levels
 *       while still wrapping long inner calls as calls.</li>
 *   <li>{@code emitRhsStatementInBlock} tracks control-flow headers ({@code if}/
 *       {@code else if}/{@code else}, {@code for}, {@code while}, {@code do},
 *       {@code switch}, {@code try}/{@code catch}/{@code finally},
 *       {@code synchronized}) so their single-statement bodies are indented one
 *       level deeper. A trailing clause ({@code else}, {@code catch},
 *       {@code finally}, or the {@code while} of a do-while) aligns back to the
 *       header it binds to, whether that header's body was braced or not.</li>
 * </ul>
 */
final class RhsFormatter {
  private final Emitter e;

  // One entry per "{" open in the consequence being emitted: the extra depth
  // (0 or 1) a label-only case/default added inside that block, unwound at the
  // next label in the same block or at the block's own "}" — never by a "}"
  // that closes a nested if, loop or switch.
  private final Deque<Integer> caseBumps = new ArrayDeque<>();

  /** Kinds of control-flow headers tracked while emitting a consequence. */
  private enum Kind {
    IF, ELSE, FOR, WHILE, DO, SWITCH, TRY, SYNCHRONIZED, CATCH, FINALLY
  }

  /**
   * Tracks a control-flow header ({@code if}, {@code else if}, {@code else},
   * {@code for}, {@code while}, {@code do}, {@code switch}, {@code try},
   * {@code catch}, {@code finally}, {@code synchronized}) while its body is
   * being emitted.
   *
   * <p>{@code baseDepth} is the indentation level at which the header itself
   * was emitted; an unbraced body runs at {@code baseDepth + 1}. Once the body
   * statement has been emitted, {@code consequenceDone} is set to {@code true}.
   */
  private static final class ControlContext {
    final int baseDepth;
    final int blockDepth;
    final Kind kind;
    boolean consequenceDone;

    ControlContext(int baseDepth, int blockDepth, Kind kind) {
      this.baseDepth = baseDepth;
      this.blockDepth = blockDepth;
      this.kind = kind;
      this.consequenceDone = false;
    }

    boolean canTakeElse() {
      return kind == Kind.IF;
    }
  }

  // Sentinel stored in blockOwners for a "{" that is not a control header's block.
  private static final ControlContext NO_BLOCK_OWNER = new ControlContext(-1, -1, Kind.SYNCHRONIZED);

  // Stack of pending unbraced control headers whose single-statement
  // consequence has not yet been fully emitted and unwound.
  private final Deque<ControlContext> controlStack = new ArrayDeque<>();

  // Owner of each open "{" (parallel to caseBumps): the braced control header
  // that introduced the block, or NO_BLOCK_OWNER for a plain block.
  private final Deque<ControlContext> blockOwners = new ArrayDeque<>();

  // When a "}" closes a braced control header, this remembers that header so a
  // following else/catch/finally/while can align to it. Cleared when the next
  // statement is not such a clause.
  private ControlContext pendingClause;

  RhsFormatter(Emitter e) {
    this.e = e;
  }

  void visitRhs(DRL10Parser.RhsContext ctx) {
    e.emitHiddenTokensBefore(ctx);
    e.emit(e.indent() + "then");
    e.newline();
    e.depth++;

    emitConsequenceBody(ctx.consequenceBody());

    for (DRL10Parser.NamedConsequenceContext nc : ctx.namedConsequence()) {
      e.depth--;
      // named consequence header: "then[name]"
      String ncText = nc.RHS_NAMED_CONSEQUENCE_THEN().getText();
      e.emit(e.indent() + ncText);
      e.newline();
      e.depth++;
      emitConsequenceBody(nc.consequenceBody());
    }

    e.depth--;
  }

  private void emitConsequenceBody(DRL10Parser.ConsequenceBodyContext ctx) {
    if (ctx == null || ctx.getChildCount() == 0) return;
    int entryDepth = e.depth;
    caseBumps.clear();
    controlStack.clear();
    blockOwners.clear();
    pendingClause = null;

    int startIdx = ctx.getStart().getTokenIndex();
    int stopIdx = ctx.getStop().getTokenIndex();

    // Collect visible RHS tokens into statements. A statement boundary is
    // a newline where paren depth is 0 (balanced). Newlines inside parens
    // are continuation lines and belong to the same statement.
    List<String> stmtTokens = new ArrayList<>();
    boolean pendingBlankLine = false;
    int parenDepth = 0;
    int lastTokenLine = -1;

    for (int i = startIdx; i <= stopIdx; i++) {
      Token t = e.tokens.get(i);
      String text = t.getText();

      if (t.getChannel() == Token.HIDDEN_CHANNEL) {
        if (text.contains("\n") && parenDepth == 0) {
          if (!stmtTokens.isEmpty()) {
            emitRhsStatementInBlock(stmtTokens);
            stmtTokens.clear();
          }
          long nlCount = text.chars().filter(c -> c == '\n').count();
          if (nlCount > 1) pendingBlankLine = true;
        }
        // Newlines inside parens are ignored (tokens collected into same statement)
        continue;
      }

      if (Emitter.isComment(t)) {
        // A comment sharing its source line with the previous token is a
        // trailing comment (e.g. "insert( new Foo() ); // audit note") —
        // flush the statement it trails, then reattach it to that line
        // instead of dropping it onto a fresh one.
        boolean trailsPreviousToken = t.getLine() == lastTokenLine && parenDepth == 0;
        if (!stmtTokens.isEmpty() && parenDepth == 0) {
          emitRhsStatementInBlock(stmtTokens);
          stmtTokens.clear();
        }
        if (trailsPreviousToken) {
          e.appendToLastLine(" " + text.trim());
          e.newline();
        } else {
          if (pendingBlankLine) { e.blankLine(); pendingBlankLine = false; }
          e.emit(e.indent() + text.trim());
          e.newline();
        }
        continue;
      }

      // Track paren depth for statement boundary detection.
      // Only count () — curly braces are block delimiters (switch, if, for)
      // and should not suppress newline-based statement splitting.
      if (text.equals("(")) parenDepth++;
      else if (text.equals(")")) parenDepth = Math.max(0, parenDepth - 1);

      // case/default keywords at top level act as statement boundaries so
      // that multiple cases concatenated on one line are split correctly
      // (e.g. badly-formatted input: "break; case 2: ...").
      if (isCaseLabelStart(text) && parenDepth == 0 && !stmtTokens.isEmpty()) {
        emitRhsStatementInBlock(stmtTokens);
        stmtTokens.clear();
      }

      if (pendingBlankLine) { e.blankLine(); pendingBlankLine = false; }
      stmtTokens.add(text);
      lastTokenLine = t.getLine();
    }
    if (!stmtTokens.isEmpty()) {
      emitRhsStatementInBlock(stmtTokens);
    }

    if (pendingClause != null) {
      finalizeCompletedConsequence();
      pendingClause = null;
    }
    caseBumps.clear();
    controlStack.clear();
    blockOwners.clear();
    e.depth = entryDepth;

    e.lastEmittedTokenIndex = Math.max(e.lastEmittedTokenIndex, stopIdx);
  }

  /**
   * Wrapper around {@link #emitRhsStatement} that manages brace-depth,
   * case/default label splitting, and unbraced {@code if}/{@code else if}/
   * {@code else} indentation so that consequence bodies are formatted using
   * standard Java indentation rules.
   *
   * <p>Switch blocks are formatted as:
   * <pre>
   *   switch( x )
   *   {
   *     case 1:
   *       value = ...; break;
   *     default:
   *       value = ...;
   *   }
   * </pre>
   *
   * <p>Unbraced {@code if}/{@code else if}/{@code else} chains are indented as:
   * <pre>
   *   if ( cond )
   *     doSomething();
   *   else if ( other )
   *     doOther();
   *   else
   *     doDefault();
   *   afterChain();
   * </pre>
   *
   * <p>Rules:
   * <ul>
   *   <li>Statement starting with {@code }} → unwind the case bump of the block
   *       being closed, then decrement depth before emit. Also pops any completed
   *       {@code if} contexts whose braced block is now closing.</li>
   *   <li>Statement ending with {@code {} → increment depth after emit and open
   *       a block with no case bump yet.</li>
   *   <li>Statement starting with {@code case} or {@code default} → unwind the
   *       enclosing block's case bump, then split at the first top-level
   *       {@code :}: a label with its consequence on the same line is emitted
   *       label, consequence one level deeper, depth restored; a label alone
   *       bumps the block by 1 for the statements that follow.</li>
   *   <li>Statement that is an unbraced {@code if}/{@code else if}/{@code else}/
   *       {@code for}/{@code while} header → push a {@link ControlContext} and increment
   *       depth so the next statement (the single-statement consequence) is emitted
   *       one level in.</li>
   *   <li>An {@code else} or {@code else if} clause → restore depth to the base
   *       depth of the matching {@code if} context before emitting the clause.</li>
   *   <li>Any other statement → pop completed {@link ControlContext} entries, restoring
   *       depth to where it was before the unbraced chain began.</li>
   * </ul>
   */
  private void emitRhsStatementInBlock(List<String> toks) {
    if (toks.isEmpty()) return;

    String first = toks.get(0);
    String last  = toks.get(toks.size() - 1);
    boolean closesOnly = toks.size() == 1 && first.equals("}");
    boolean startsWithClose = first.equals("}");
    boolean isStandaloneOpenBrace = toks.size() == 1 && first.equals("{");
    boolean isClause = isClauseStatement(toks);

    // Resolve a clause left pending by a braced header whose "}" was just emitted.
    // If this statement is not that clause, the braced statement is complete and
    // any enclosing unbraced header whose body it was is now complete too.
    if (pendingClause != null) {
      if (!(isClause && clauseMatches(toks, pendingClause))) {
        finalizeCompletedConsequence();
        pendingClause = null;
      }
    }

    // ── Step 1: depth adjustments before emitting ────────────────────────────

    if (closesOnly) {
      // Close the innermost block, restoring the header's depth. If the block
      // was owned by a control header, defer unwinding enclosing contexts until
      // we know whether a trailing else/catch/finally/while follows. Otherwise
      // (e.g. modify, anonymous class, bare block) the statement is complete now
      // and any enclosing unbraced headers can be finalized right after "}".
      e.depth -= caseBumps.isEmpty() ? 0 : caseBumps.pop();
      e.depth--;
      discardControlContextsDeeperThan(caseBumps.size());
      ControlContext owner = blockOwners.isEmpty() ? NO_BLOCK_OWNER : blockOwners.pop();
      if (owner != NO_BLOCK_OWNER) {
        owner.consequenceDone = true;
        pendingClause = owner;
        emitRhsStatement(toks);
      } else {
        emitRhsStatement(toks);
        finalizeCompletedConsequence();
      }
      return;
    }

    if (startsWithClose) {
      // Same-line close + continuation ("} else", "} else {", "} catch ...").
      // The clause part is handled below; do not raise a pendingClause here.
      e.depth -= caseBumps.isEmpty() ? 0 : caseBumps.pop();
      e.depth--;
      discardControlContextsDeeperThan(caseBumps.size());
      if (!blockOwners.isEmpty()) {
        blockOwners.pop();
      }
    } else if (isStandaloneOpenBrace) {
      // Standalone opening brace on the next line (Allman style): it belongs to
      // the preceding header, so align it to that header's base depth and hand
      // the header over as the block's owner.
      ControlContext header = null;
      if (!controlStack.isEmpty()
          && !controlStack.peek().consequenceDone
          && controlStack.peek().blockDepth == caseBumps.size()) {
        header = controlStack.peek();
        e.depth = header.baseDepth;
      }
      emitRhsStatement(toks);
      if (last.equals("{")) {
        openBlock(header);
        if (header != null) {
          controlStack.pop();
        }
      }
      return;
    } else if (isClause) {
      applyClauseDepth(toks);
    } else {
      popCompletedControlContexts(caseBumps.size());
    }

    // ── Step 2: case / default label splitting ───────────────────────────────
    // Handles: "case", "default" (separate tokens) and "default:" (fused token).
    if (isCaseLabelStart(first)) {
      e.depth -= currentCaseBump();
      setCurrentCaseBump(0);

      // In RHS mode the colon is often fused with the preceding token (e.g. "1:",
      // "default:") because RHS_CHUNK matches all non-delimiter chars greedily.
      // findCaseLabelColon handles both standalone ":" and fused "...:" tokens.
      int colonIdx = findCaseLabelColon(toks);

      if (colonIdx >= 0 && colonIdx < toks.size() - 1) {
        emitRhsStatement(new ArrayList<>(toks.subList(0, colonIdx + 1)));
        e.depth++;
        emitRhsStatement(new ArrayList<>(toks.subList(colonIdx + 1, toks.size())));
        e.depth--;
      } else {
        emitRhsStatement(toks);
        e.depth++;
        setCurrentCaseBump(1);
      }
      if (last.equals("{")) openBlock(null);
      return;
    }

    // ── Step 3: emit ─────────────────────────────────────────────────────────
    emitRhsStatement(toks);

    // ── Step 4: depth adjustments after emitting ─────────────────────────────
    if (last.equals("{")) {
      Kind kind = headerKind(toks);
      ControlContext frame = kind == null ? null : new ControlContext(e.depth, caseBumps.size(), kind);
      openBlock(frame);
    } else {
      Kind kind = headerKind(toks);
      if (kind != null && isUnbracedHeader(toks)) {
        controlStack.push(new ControlContext(e.depth, caseBumps.size(), kind));
        e.depth++;
      } else if (!controlStack.isEmpty()
          && controlStack.peek().kind == Kind.DO
          && !controlStack.peek().consequenceDone
          && controlStack.peek().blockDepth == caseBumps.size()) {
        // The unbraced body of a do statement is complete; the do-while tail
        // (`while ( ... );`) aligns back to the do's base depth.
        ControlContext doCtx = controlStack.pop();
        doCtx.consequenceDone = true;
        e.depth = doCtx.baseDepth;
        pendingClause = doCtx;
      } else {
        finalizeCompletedConsequence();
      }
    }
  }

  private void openBlock(ControlContext owner) {
    e.depth++;
    caseBumps.push(0);
    blockOwners.push(owner == null ? NO_BLOCK_OWNER : owner);
  }

  // ── Control context helpers ───────────────────────────────────────────────

  /** Discard any unbraced control contexts that belonged to a now-closed inner block. */
  private void discardControlContextsDeeperThan(int blockDepth) {
    while (!controlStack.isEmpty() && controlStack.peek().blockDepth > blockDepth) {
      controlStack.pop();
    }
  }

  /**
   * Pop completed {@link ControlContext} entries at {@code blockDepth} from the
   * top of the stack, restoring {@code e.depth} appropriately.
   */
  private void popCompletedControlContexts(int blockDepth) {
    int targetDepth = -1;
    while (!controlStack.isEmpty()
        && controlStack.peek().blockDepth == blockDepth
        && controlStack.peek().consequenceDone) {
      targetDepth = controlStack.pop().baseDepth;
    }
    if (targetDepth >= 0) {
      if (controlStack.isEmpty() || controlStack.peek().blockDepth != blockDepth) {
        e.depth = targetDepth;
      } else {
        e.depth = controlStack.peek().baseDepth + 1;
      }
    }
  }

  /**
   * Align {@code e.depth} to the base depth of the innermost {@link ControlContext}
   * that can still take an {@code else} clause ({@code consequenceDone == true}
   * and {@code canTakeElse() == true}). Pops any intervening completed contexts
   * that cannot take an else.
   */
  private void alignDepthForElse() {
    int blockDepth = caseBumps.size();
    // First pop any contexts at the current block depth that are done and cannot take an else.
    while (!controlStack.isEmpty()
        && controlStack.peek().blockDepth == blockDepth
        && controlStack.peek().consequenceDone
        && !controlStack.peek().canTakeElse()) {
      controlStack.pop();
    }
    // If the top is a completed context that can take an else, align to it.
    if (!controlStack.isEmpty()
        && controlStack.peek().blockDepth == blockDepth
        && controlStack.peek().consequenceDone
        && controlStack.peek().canTakeElse()) {
      e.depth = controlStack.peek().baseDepth;
      // The else will become the new header; remove the matched context so the
      // else's own ControlContext replaces it.
      controlStack.pop();
    }
  }

  /**
   * Classify a statement as a control-flow header, skipping any leading
   * {@code }} (a same-line close/continuation such as {@code } else}).
   * Returns {@code null} when the statement is not a control header.
   */
  private Kind headerKind(List<String> toks) {
    if (toks.isEmpty()) return null;
    int i = 0;
    while (i < toks.size() && toks.get(i).equals("}")) {
      i++;
    }
    if (i >= toks.size()) return null;
    String t = toks.get(i);
    switch (t) {
      case "if":
        return Kind.IF;
      case "for":
        return Kind.FOR;
      case "while":
        return Kind.WHILE;
      case "switch":
        return Kind.SWITCH;
      case "try":
        return Kind.TRY;
      case "synchronized":
        return Kind.SYNCHRONIZED;
      case "do":
        return Kind.DO;
      case "catch":
        return Kind.CATCH;
      case "finally":
        return Kind.FINALLY;
      case "else":
        return (i + 1 < toks.size() && toks.get(i + 1).equals("if")) ? Kind.IF : Kind.ELSE;
      default:
        return null;
    }
  }

  /**
   * Returns {@code true} if {@code toks} is an unbraced control header that
   * expects exactly one statement as its body (no opening {@code {} on this
   * line). Covers {@code if}/{@code else if}, {@code for}, {@code while},
   * {@code switch}, {@code synchronized}, {@code catch}, and the bare forms
   * {@code try}, {@code do}, {@code else}, {@code finally}.
   */
  private boolean isUnbracedHeader(List<String> toks) {
    if (toks.isEmpty()) return false;
    Kind kind = headerKind(toks);
    if (kind == null) return false;
    String last = toks.get(toks.size() - 1);
    if (last.equals("{") || last.equals(";") || last.equals(",")) return false;
    if (last.equals(")")) return true;
    int i = 0;
    while (i < toks.size() && toks.get(i).equals("}")) {
      i++;
    }
    int remaining = toks.size() - i;
    return remaining == 1
        && (kind == Kind.TRY || kind == Kind.DO || kind == Kind.ELSE || kind == Kind.FINALLY);
  }

  /** Returns {@code true} for a trailing clause that can attach to a closed braced header. */
  private boolean isClauseStatement(List<String> toks) {
    if (toks.isEmpty()) return false;
    Kind kind = headerKind(toks);
    if (kind == null) return false;
    if (startsLikeElse(toks)) return true;
    if (kind == Kind.CATCH || kind == Kind.FINALLY) return true;
    // do { ... } while ( ... );
    return kind == Kind.WHILE && pendingClause != null && pendingClause.kind == Kind.DO;
  }

  /** Whether the clause in {@code toks} binds to the just-closed header {@code pending}. */
  private boolean clauseMatches(List<String> toks, ControlContext pending) {
    Kind clauseKind = headerKind(toks);
    if (clauseKind == null) return false;
    switch (pending.kind) {
      case IF:
        return clauseKind == Kind.ELSE || clauseKind == Kind.IF; // else / else if
      case TRY:
      case CATCH:
        return clauseKind == Kind.CATCH || clauseKind == Kind.FINALLY;
      case DO:
        return clauseKind == Kind.WHILE;
      default:
        return false;
    }
  }

  /**
   * Align a trailing clause ({@code else}, {@code catch}, {@code finally},
   * {@code while} of a do-while) with the header it belongs to before emitting.
   */
  private void applyClauseDepth(List<String> toks) {
    if (pendingClause != null && clauseMatches(toks, pendingClause)) {
      // The braced header closed on the previous line; the clause aligns to it.
      e.depth = pendingClause.baseDepth;
      pendingClause = null;
      return;
    }
    if (startsLikeElse(toks)) {
      alignDepthForElse();
    }
  }

  /**
   * Mark the completed unbraced headers at the current brace nesting depth and
   * restore depth to the outermost of them, so the next sibling statement (and
   * anything after it) starts at the enclosing base indentation.
   */
  private void finalizeCompletedConsequence() {
    if (controlStack.isEmpty()) return;
    int blockDepth = caseBumps.size();
    if (controlStack.peek().blockDepth != blockDepth) return;
    int targetDepth = e.depth;
    boolean any = false;
    for (ControlContext ctx : controlStack) {
      if (ctx.blockDepth != blockDepth) {
        break;
      }
      ctx.consequenceDone = true;
      targetDepth = ctx.baseDepth;
      any = true;
    }
    if (any) {
      e.depth = targetDepth;
    }
  }

  /**
   * Returns {@code true} if the statement starts with an {@code else} clause
   * (possibly preceded by {@code }}).
   * Covers: {@code "else"}, {@code "else if (...)"}, {@code "} else"},
   * {@code "} else if (...)"}.
   */
  private boolean startsLikeElse(List<String> toks) {
    if (toks.isEmpty()) return false;
    String first = toks.get(0);
    if ("else".equals(first)) return true;
    if ("}".equals(first) && toks.size() >= 2 && "else".equals(toks.get(1))) return true;
    return false;
  }

  private int currentCaseBump() {
    return caseBumps.isEmpty() ? 0 : caseBumps.peek();
  }

  private void setCurrentCaseBump(int bump) {
    if (!caseBumps.isEmpty()) {
      caseBumps.pop();
    }
    caseBumps.push(bump);
  }

  /** Returns true if {@code first} is the opening token of a case/default label. */
  private boolean isCaseLabelStart(String first) {
    return "case".equals(first) || "default".equals(first) || "default:".equals(first);
  }

  /**
   * Find the index of the case/default label colon within {@code toks}.
   * In RHS mode the colon is often fused with the preceding token by the
   * {@code RHS_CHUNK} rule (e.g. {@code "1:"}, {@code "default:"}).
   * Matches both a standalone {@code ":"} token and any token that ends
   * with {@code ':'} at paren depth 0.
   * Scanning starts at index 1 (skipping the opening keyword).
   */
  private int findCaseLabelColon(List<String> toks) {
    int pd = 0;
    for (int i = 1; i < toks.size(); i++) {
      String t = toks.get(i);
      if (t.equals("(") || t.equals("{")) pd++;
      else if (t.equals(")") || t.equals("}")) pd = Math.max(0, pd - 1);
      else if (pd == 0 && t.endsWith(":")) return i;
    }
    return -1;
  }

  /**
   * Emit a single RHS statement (list of visible tokens).
   * If it fits on one line at the current indent, emit compact.
   * Otherwise, fully expand: break after every "(" that contains commas,
   * put each argument on its own line, close ")" on its own line aligned
   * with the opening.
   */
  private void emitRhsStatement(List<String> toks) {
    if (toks.isEmpty()) return;

    // Build compact single-line version
    String compact = rhsBuildCompact(toks);
    String fullLine = e.indent() + compact;

    if (fullLine.length() <= e.options.lineLength()) {
      e.emit(fullLine);
      e.newline();
      return;
    }

    // Fully expand the statement
    rhsEmitExpanded(toks);
  }

  /**
   * Build a compact single-line representation of RHS tokens with proper spacing.
   */
  private String rhsBuildCompact(List<String> toks) {
    StringBuilder sb = new StringBuilder();
    String prev = "";
    for (String tok : toks) {
      if (!prev.isEmpty() && e.spacing.rhsNeedsSpace(prev, tok)) {
        sb.append(' ');
      }
      sb.append(tok);
      prev = tok;
    }
    return sb.toString();
  }

  /**
   * Emit an expanded RHS statement.
   *
   * <p>For a control-flow header ({@code if}, {@code else if}, {@code while},
   * {@code for}, {@code switch}, {@code catch}, {@code synchronized}, or
   * {@code } while (...);}), the outer condition {@code ( ... )} never breaks
   * immediately after {@code (} and keeps its closing {@code )} on the last
   * line of the condition. Top-level {@code &&} and {@code ||} operators (and
   * top-level {@code |} inside {@code catch} headers) break onto continuation
   * lines indented two levels deeper than the header. Any nested method or
   * constructor call inside the condition that still exceeds the line limit
   * wraps using the standard call rules.
   *
   * <p>For all other statements (and for inner calls inside a condition), every
   * {@code "("} marked by {@link #rhsMarkExpanded} breaks after {@code "("},
   * puts each comma-separated arg on its own line, and puts {@code ")"} on its
   * own line aligned with the {@code "("}.
   */
  private void rhsEmitExpanded(List<String> origToks) {
    int condOpenIdx = findControlParenOpen(origToks);
    int condCloseIdx = condOpenIdx >= 0 ? rhsFindMatchingClose(origToks, condOpenIdx) : -1;
    if (condCloseIdx < 0) {
      condOpenIdx = -1;
    }

    boolean isCatchHeader = condOpenIdx > 0 && "catch".equals(origToks.get(condOpenIdx - 1));
    boolean wrapControlHeader = condOpenIdx >= 0
        && headerExceedsLineLength(origToks, condCloseIdx);
    List<String> toks = wrapControlHeader
        ? splitControlHeaderOperators(origToks, condOpenIdx, condCloseIdx, isCatchHeader)
        : origToks;
    if (wrapControlHeader) {
      condCloseIdx = rhsFindMatchingClose(toks, condOpenIdx);
    }

    boolean[] condGroupBreak = new boolean[toks.size()];
    boolean[] expanded = rhsMarkExpanded(
        toks, condOpenIdx, condCloseIdx, wrapControlHeader, isCatchHeader, condGroupBreak);

    int rhsDepth = 0;
    int condContIndent = 0;
    StringBuilder currentLine = new StringBuilder();
    String prev = "";

    for (int ti = 0; ti < toks.size(); ti++) {
      String tok = toks.get(ti);
      boolean isOpen = tok.equals("(") || tok.equals("{");
      boolean isClose = tok.equals(")") || tok.equals("}");
      boolean isComma = tok.equals(",");

      if (wrapControlHeader && ti > condOpenIdx && ti < condCloseIdx
          && isControlBreak(toks, ti, condGroupBreak, condOpenIdx, isCatchHeader)) {
        String text = currentLine.toString().stripTrailing();
        if (!text.isEmpty()) {
          int offset = rhsLineOffset(condContIndent, rhsDepth, true);
          e.emit(e.indent() + e.options.indentUnit().repeat(offset) + text);
          e.newline();
          currentLine.setLength(0);
        }
        int enc = rhsFindEnclosingOpen(toks, ti);
        condContIndent = controlBreakIndent(toks, enc, condGroupBreak, condOpenIdx);
        currentLine.append(tok);
        prev = tok;
        continue;
      }

      boolean inCond = wrapControlHeader && (condContIndent > 0 || ti <= condCloseIdx);

      if (isClose) {
        if (condOpenIdx < 0) {
          rhsDepth = Math.max(0, rhsDepth - 1);
        }
        // If the matching open was expanded, put ")" on its own line
        int matchIdx = rhsFindMatchingOpen(toks, ti);
        if (matchIdx >= 0 && expanded[matchIdx]) {
          if (condOpenIdx >= 0) {
            rhsDepth = Math.max(0, rhsDepth - 1);
          }
          int flushOffset = rhsLineOffset(condContIndent, rhsDepth + 1, inCond);
          // Flush any pending content
          String text = currentLine.toString().stripTrailing();
          if (!text.isEmpty()) {
            e.emit(e.indent() + e.options.indentUnit().repeat(flushOffset) + text);
            e.newline();
            currentLine.setLength(0);
            if (ti >= condCloseIdx) {
              condContIndent = 0;
            }
          }
          // ")" at the same depth as the "("
          currentLine.append(tok);
        } else {
          if (!prev.isEmpty() && currentLine.length() > 0 && e.spacing.rhsNeedsSpace(prev, tok)) {
            currentLine.append(' ');
          }
          currentLine.append(tok);
        }
      } else if (isOpen) {
        if (!prev.isEmpty() && e.spacing.rhsNeedsSpace(prev, tok)) {
          currentLine.append(' ');
        }
        currentLine.append(tok);
        if (expanded[ti]) {
          int offset = rhsLineOffset(condContIndent, rhsDepth, inCond);
          // Break after "(": emit current line, continue on next
          e.emit(e.indent() + e.options.indentUnit().repeat(offset) + currentLine.toString().stripTrailing());
          e.newline();
          currentLine.setLength(0);
          if (ti >= condCloseIdx) {
            condContIndent = 0;
          }
          if (condOpenIdx >= 0) {
            rhsDepth++;
          }
        }
        if (condOpenIdx < 0) {
          rhsDepth++;
        }
      } else if (isComma) {
        currentLine.append(tok);
        // If the enclosing paren group is expanded, break after ","
        int enclosingOpen = rhsFindEnclosingOpen(toks, ti);
        if (enclosingOpen >= 0 && expanded[enclosingOpen]) {
          int offset = rhsLineOffset(condContIndent, rhsDepth, inCond);
          e.emit(e.indent() + e.options.indentUnit().repeat(offset) + currentLine.toString().stripTrailing());
          e.newline();
          currentLine.setLength(0);
          if (ti >= condCloseIdx) {
            condContIndent = 0;
          }
        }
      } else {
        if (!prev.isEmpty() && currentLine.length() > 0 && e.spacing.rhsNeedsSpace(prev, tok)) {
          currentLine.append(' ');
        }
        currentLine.append(tok);
      }
      prev = tok;
    }
    // Flush remainder
    String remaining = currentLine.toString().stripTrailing();
    if (!remaining.isEmpty()) {
      boolean inCond = wrapControlHeader && condContIndent > 0;
      int offset = rhsLineOffset(condContIndent, rhsDepth, inCond);
      e.emit(e.indent() + e.options.indentUnit().repeat(offset) + remaining);
      e.newline();
    }
  }

  private int rhsLineOffset(int condContIndent, int callDepth, boolean inCondition) {
    if (!inCondition) {
      return callDepth;
    }
    if (callDepth == 0) {
      return condContIndent;
    }
    return (condContIndent == 0 ? 1 : condContIndent) + callDepth;
  }

  private boolean headerExceedsLineLength(List<String> toks, int condCloseIdx) {
    int headerEnd = condCloseIdx;
    if (condCloseIdx + 1 < toks.size()) {
      String next = toks.get(condCloseIdx + 1);
      if ("{".equals(next) || ";".equals(next)) {
        headerEnd = condCloseIdx + 1;
      }
    }
    String compactHeader = rhsBuildCompact(toks.subList(0, headerEnd + 1));
    return e.indent().length() + compactHeader.length() > e.options.lineLength();
  }

  private List<String> splitControlHeaderOperators(
      List<String> toks, int condOpenIdx, int condCloseIdx, boolean isCatchHeader) {
    List<String> out = new ArrayList<>(toks.size());
    for (int i = 0; i < toks.size(); i++) {
      String tok = toks.get(i);
      if (i <= condOpenIdx || i >= condCloseIdx
          || tok.startsWith("\"") || tok.startsWith("'")) {
        out.add(tok);
        continue;
      }
      splitOperatorChunks(tok, isCatchHeader, out);
    }
    return out;
  }

  private static void splitOperatorChunks(String tok, boolean isCatchHeader, List<String> out) {
    int start = 0;
    int len = tok.length();
    for (int p = 0; p < len; ) {
      if ((tok.startsWith("&&", p) || tok.startsWith("||", p))) {
        if (p > start) {
          out.add(tok.substring(start, p));
        }
        out.add(tok.substring(p, p + 2));
        p += 2;
        start = p;
      } else if (isCatchHeader && tok.charAt(p) == '|') {
        if (p > start) {
          out.add(tok.substring(start, p));
        }
        out.add("|");
        p++;
        start = p;
      } else {
        p++;
      }
    }
    if (start < len) {
      out.add(tok.substring(start));
    }
  }

  /**
   * Mark which opening parens need expansion. For a control-flow header that
   * exceeds {@code options.lineLength()}, first mark the condition and any
   * overflowing parenthesized boolean groups in {@code condGroupBreak}, then
   * mark overflowing inner calls (and post-condition blocks) in {@code expanded}.
   */
  private boolean[] rhsMarkExpanded(
      List<String> toks,
      int condOpenIdx,
      int condCloseIdx,
      boolean wrapControlHeader,
      boolean isCatchHeader,
      boolean[] condGroupBreak) {
    boolean[] expanded = new boolean[toks.size()];

    if (wrapControlHeader) {
      if (!hasDirectTernary(toks, condOpenIdx, condCloseIdx)) {
        condGroupBreak[condOpenIdx] = true;
      }
      for (int i = condOpenIdx + 1; i < condCloseIdx; i++) {
        if (!toks.get(i).equals("(") || isCallOpenParen(toks, i)) continue;
        int matchClose = rhsFindMatchingClose(toks, i);
        if (matchClose <= i + 1) continue;
        int enc = rhsFindEnclosingOpen(toks, i);
        if (enc < 0 || !condGroupBreak[enc]) continue;
        if (!hasDirectBreakableOperator(toks, i, matchClose, isCatchHeader)
            || hasDirectTernary(toks, i, matchClose)) {
          continue;
        }
        int lineLen = simulateLineLength(
            toks, expanded, condGroupBreak, i, matchClose,
            condOpenIdx, condCloseIdx, wrapControlHeader, isCatchHeader);
        if (lineLen > e.options.lineLength()) {
          condGroupBreak[i] = true;
        }
      }
    }

    boolean changed = true;
    while (changed) {
      changed = false;
      for (int i = 0; i < toks.size(); i++) {
        if (!toks.get(i).equals("(") && !toks.get(i).equals("{")) continue;
        if (expanded[i] || condGroupBreak[i]) continue;
        if (i == condOpenIdx) continue;

        int matchClose = rhsFindMatchingClose(toks, i);
        if (matchClose <= i + 1) continue;

        if (condOpenIdx >= 0 && i > condOpenIdx && i < condCloseIdx) {
          if (!wrapControlHeader) continue;
          if (toks.get(i).equals("(") && !isCallOpenParen(toks, i)) continue;
        }

        // Simulate rendering to find the line length at this "("
        int lineLen = simulateLineLength(
            toks, expanded, condGroupBreak, i, matchClose,
            condOpenIdx, condCloseIdx, wrapControlHeader, isCatchHeader);

        if (lineLen > e.options.lineLength()) {
          expanded[i] = true;
          changed = true;
        }
      }
    }
    return expanded;
  }

  /**
   * Simulate rendering to compute the line length that would result
   * from the "(" at openIdx through its matching ")".
   * Accounts for already-expanded groups and condition breaks.
   */
  private int simulateLineLength(
      List<String> toks,
      boolean[] expanded,
      boolean[] condGroupBreak,
      int openIdx,
      int closeIdx,
      int condOpenIdx,
      int condCloseIdx,
      boolean wrapControlHeader,
      boolean isCatchHeader) {
    // Find where the current line starts (after the last expansion or condition break)
    int lineStart = 0;
    for (int j = openIdx - 1; j >= 0; j--) {
      if (condOpenIdx >= 0 && (toks.get(j).equals(")") || toks.get(j).equals("}"))) {
        int matchOpen = rhsFindMatchingOpen(toks, j);
        if (matchOpen >= 0 && expanded[matchOpen]) {
          lineStart = j;
          break;
        }
      }
      if ((toks.get(j).equals("(") || toks.get(j).equals("{")) && expanded[j]) {
        lineStart = j + 1;
        break;
      }
      if (toks.get(j).equals(",")) {
        int enc = rhsFindEnclosingOpen(toks, j);
        if (enc >= 0 && expanded[enc]) {
          lineStart = j + 1;
          break;
        }
      }
      if (wrapControlHeader && j > condOpenIdx && j < condCloseIdx
          && isControlBreak(toks, j, condGroupBreak, condOpenIdx, isCatchHeader)) {
        lineStart = j;
        break;
      }
    }

    // Compute the depth (indent level) at lineStart
    int callDepth = 0;
    if (condOpenIdx >= 0) {
      for (int j = 0; j < lineStart; j++) {
        if ((toks.get(j).equals("(") || toks.get(j).equals("{")) && expanded[j]) {
          callDepth++;
        } else if (toks.get(j).equals(")") || toks.get(j).equals("}")) {
          int matchOpen = rhsFindMatchingOpen(toks, j);
          if (matchOpen >= 0 && expanded[matchOpen]) {
            callDepth = Math.max(0, callDepth - 1);
          }
        }
      }
      if (lineStart < toks.size()
          && (toks.get(lineStart).equals(")") || toks.get(lineStart).equals("}"))) {
        int matchOpen = rhsFindMatchingOpen(toks, lineStart);
        if (matchOpen >= 0 && expanded[matchOpen]) {
          callDepth = Math.max(0, callDepth - 1);
        }
      }
    } else {
      for (int j = 0; j < lineStart; j++) {
        if (toks.get(j).equals("(") || toks.get(j).equals("{")) callDepth++;
        if (toks.get(j).equals(")") || toks.get(j).equals("}")) callDepth = Math.max(0, callDepth - 1);
      }
    }

    int condContIndent = wrapControlHeader
        ? findActiveCondContIndent(toks, lineStart, condGroupBreak, condOpenIdx, condCloseIdx, isCatchHeader)
        : 0;
    boolean inCond = wrapControlHeader && (condContIndent > 0 || lineStart <= condCloseIdx);
    int lineDepth = rhsLineOffset(condContIndent, callDepth, inCond);

    // Build the compact text from lineStart through closeIdx,
    // plus any trailing tokens that would remain on the same line
    // (e.g. ");", "));", ") {", etc.)
    int lineEnd = closeIdx;
    for (int j = closeIdx + 1; j < toks.size(); j++) {
      String t = toks.get(j);
      if (t.equals(")") || t.equals("}") || t.equals(";")
          || (condOpenIdx >= 0 && t.equals("{") && j == condCloseIdx + 1)) {
        lineEnd = j;
      } else {
        break;
      }
    }

    StringBuilder line = new StringBuilder();
    String prev = "";
    for (int j = lineStart; j <= lineEnd; j++) {
      String t = toks.get(j);
      if (!prev.isEmpty() && e.spacing.rhsNeedsSpace(prev, t)) {
        line.append(' ');
      }
      line.append(t);
      prev = t;
    }

    return e.indent().length() + e.options.indentUnit().repeat(lineDepth).length() + line.length();
  }

  /**
   * If {@code toks} starts with a control-flow header that has a parenthesized
   * condition/header clause ({@code if}, {@code else if}, {@code while},
   * {@code for}, {@code switch}, {@code catch}, {@code synchronized}, optionally
   * preceded by {@code }}), returns the token index of its opening {@code "("};
   * otherwise returns {@code -1}.
   */
  private int findControlParenOpen(List<String> toks) {
    Kind kind = headerKind(toks);
    if (kind != Kind.IF && kind != Kind.WHILE && kind != Kind.FOR
        && kind != Kind.SWITCH && kind != Kind.CATCH && kind != Kind.SYNCHRONIZED) {
      return -1;
    }
    int openIdx = toks.indexOf("(");
    return openIdx > 0 ? openIdx : -1;
  }

  private boolean isBreakableOperator(String tok, boolean isCatchHeader) {
    return "&&".equals(tok) || "||".equals(tok) || (isCatchHeader && "|".equals(tok));
  }

  /**
   * Returns {@code true} if {@code toks.get(idx)} is a breakable operator
   * ({@code &&}, {@code ||}, or {@code |} in {@code catch}) directly enclosed
   * by a breaking control-condition group.
   */
  private boolean isControlBreak(
      List<String> toks, int idx, boolean[] condGroupBreak, int condOpenIdx, boolean isCatchHeader) {
    if (!isBreakableOperator(toks.get(idx), isCatchHeader)) return false;
    int enc = rhsFindEnclosingOpen(toks, idx);
    return enc >= condOpenIdx && enc < condGroupBreak.length && condGroupBreak[enc];
  }

  private boolean hasDirectBreakableOperator(
      List<String> toks, int openIdx, int closeIdx, boolean isCatchHeader) {
    for (int i = openIdx + 1; i < closeIdx; i++) {
      if (isBreakableOperator(toks.get(i), isCatchHeader)
          && rhsFindEnclosingOpen(toks, i) == openIdx) {
        return true;
      }
    }
    return false;
  }

  private boolean hasDirectTernary(List<String> toks, int openIdx, int closeIdx) {
    for (int i = openIdx + 1; i < closeIdx; i++) {
      String t = toks.get(i);
      if (!t.startsWith("\"") && !t.startsWith("'") && t.contains("?")
          && rhsFindEnclosingOpen(toks, i) == openIdx) {
        return true;
      }
    }
    return false;
  }

  private int controlBreakIndent(
      List<String> toks, int encOpenIdx, boolean[] condGroupBreak, int condOpenIdx) {
    int groupDepth = 0;
    for (int p = encOpenIdx; p != condOpenIdx && p >= 0; p = rhsFindEnclosingOpen(toks, p)) {
      if (p < condGroupBreak.length && condGroupBreak[p]) {
        groupDepth++;
      }
    }
    return 2 + groupDepth;
  }

  private int findActiveCondContIndent(
      List<String> toks,
      int lineStart,
      boolean[] condGroupBreak,
      int condOpenIdx,
      int condCloseIdx,
      boolean isCatchHeader) {
    if (lineStart > condCloseIdx) {
      return 0;
    }
    for (int j = Math.min(lineStart, condCloseIdx - 1); j > condOpenIdx; j--) {
      if (isControlBreak(toks, j, condGroupBreak, condOpenIdx, isCatchHeader)) {
        int enc = rhsFindEnclosingOpen(toks, j);
        return controlBreakIndent(toks, enc, condGroupBreak, condOpenIdx);
      }
    }
    return 0;
  }

  /**
   * Returns {@code true} if {@code toks.get(openIdx)} is the opening {@code "("}
   * of a method or constructor call rather than a grouping or cast parenthesis.
   */
  private boolean isCallOpenParen(List<String> toks, int openIdx) {
    if (openIdx <= 0 || !toks.get(openIdx).equals("(")) return false;
    String left = toks.get(openIdx - 1);
    if (left.isEmpty() || TokenSpacing.isControlKeyword(left)) return false;
    char lc = left.charAt(left.length() - 1);
    if (Character.isLetterOrDigit(lc) || lc == '_' || lc == '$') {
      return true;
    }
    return lc == '>' && left.chars().anyMatch(Character::isLetterOrDigit);
  }

  /**
   * Find the matching closing paren/brace for the open at openIdx.
   */
  private int rhsFindMatchingClose(List<String> toks, int openIdx) {
    String openChar = toks.get(openIdx);
    String closeChar = openChar.equals("(") ? ")" : "}";
    int depth = 0;
    for (int i = openIdx; i < toks.size(); i++) {
      if (toks.get(i).equals(openChar)) depth++;
      else if (toks.get(i).equals(closeChar)) {
        depth--;
        if (depth == 0) return i;
      }
    }
    return -1;
  }

  /**
   * Find the matching opening paren/brace for the close at closeIdx.
   */
  private int rhsFindMatchingOpen(List<String> toks, int closeIdx) {
    String closeChar = toks.get(closeIdx);
    String openChar = closeChar.equals(")") ? "(" : "{";
    int depth = 0;
    for (int i = closeIdx; i >= 0; i--) {
      if (toks.get(i).equals(closeChar)) depth++;
      else if (toks.get(i).equals(openChar)) {
        depth--;
        if (depth == 0) return i;
      }
    }
    return -1;
  }

  /**
   * Find the enclosing (immediately surrounding) open delimiter for position idx.
   */
  private int rhsFindEnclosingOpen(List<String> toks, int idx) {
    int depth = 0;
    for (int i = idx - 1; i >= 0; i--) {
      String t = toks.get(i);
      if (t.equals(")") || t.equals("}") || t.equals("]")) depth++;
      else if (t.equals("(") || t.equals("{") || t.equals("[")) {
        if (depth == 0) return i;
        depth--;
      }
    }
    return -1;
  }
}
