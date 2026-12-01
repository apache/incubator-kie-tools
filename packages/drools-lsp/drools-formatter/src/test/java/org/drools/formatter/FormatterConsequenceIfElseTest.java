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

import org.junit.jupiter.api.Test;

import static org.assertj.core.api.Assertions.assertThat;

/**
 * Verifies that unbraced control-flow statements ({@code if}/{@code else if}/{@code else},
 * {@code for}, {@code while}) in a DRL consequence are indented following standard Java rules:
 * the single-statement body sits one level in from its header, an {@code else} clause
 * aligns back to the depth of the matching {@code if}, and following sibling statements
 * return to the enclosing base indentation depth.
 */
class FormatterConsequenceIfElseTest {

    private static String rule(String consequence) {
        return "package p;\n\nrule R\n  when\n    $o : Order()\n  then\n" + consequence + "\nend\n";
    }

    private static void assertStable(String formatted) {
        assertThat(DRLFormatter.format(formatted)).isEqualTo(formatted);
    }

    // ── 1. Plain unbraced if ─────────────────────────────────────────────────

    @Test
    void unbracedIfIndentsConsequence() {
        String out = DRLFormatter.format(rule(
                "    if( $o.isUrgent() )\n    expedite( $o );\n    afterChain();"));

        assertThat(out).contains(
                "    if ( $o.isUrgent() )\n      expedite( $o );\n    afterChain();\n");
        assertStable(out);
    }

    // ── 2. Unbraced if / else ────────────────────────────────────────────────

    @Test
    void ifElseWithoutBraces() {
        String out = DRLFormatter.format(rule(
                "    if( $o.isUrgent() )\n    expedite( $o );\n    else\n    hold( $o );"));

        assertThat(out).contains(
                "    if ( $o.isUrgent() )\n      expedite( $o );\n    else\n      hold( $o );\n");
        assertStable(out);
    }

    // ── 3. Unbraced if / else if / else ──────────────────────────────────────

    @Test
    void ifElseIfElseWithoutBraces() {
        String out = DRLFormatter.format(rule(
                "    if( $o.getPriority() == 1 )\n    expedite( $o );\n"
                + "    else if( $o.getPriority() == 2 )\n    ship( $o );\n"
                + "    else\n    hold( $o );\n"
                + "    afterChain();"));

        assertThat(out).contains(
                "    if ( $o.getPriority() == 1 )\n      expedite( $o );\n"
                + "    else if ( $o.getPriority() == 2 )\n      ship( $o );\n"
                + "    else\n      hold( $o );\n"
                + "    afterChain();\n");
        assertStable(out);
    }

    // ── 4. Braced if, unbraced else ──────────────────────────────────────────

    @Test
    void bracedIfUnbracedElse() {
        String out = DRLFormatter.format(rule(
                "    if( $o.isUrgent() ) {\n    expedite( $o );\n    } else\n    ship( $o );"));

        assertThat(out).contains(
                "    if ( $o.isUrgent() ) {\n      expedite( $o );\n    } else\n      ship( $o );\n");
        assertStable(out);
    }

    // ── 5. Unbraced if, braced else ──────────────────────────────────────────

    @Test
    void unbracedIfBracedElse() {
        String out = DRLFormatter.format(rule(
                "    if( $o.isUrgent() )\n    expedite( $o );\n    else {\n    ship( $o );\n    }"));

        assertThat(out).contains(
                "    if ( $o.isUrgent() )\n      expedite( $o );\n    else {\n      ship( $o );\n    }\n");
        assertStable(out);
    }

    // ── 6. Nested unbraced if ────────────────────────────────────────────────

    @Test
    void nestedUnbracedIf() {
        String out = DRLFormatter.format(rule(
                "    if( $o.isActive() )\n    if( $o.isUrgent() )\n    expedite( $o );\n    afterChain();"));

        assertThat(out).contains(
                "    if ( $o.isActive() )\n      if ( $o.isUrgent() )\n        expedite( $o );\n    afterChain();\n");
        assertStable(out);
    }

    // ── 7. Single unbraced if inside a braced block ──────────────────────────

    @Test
    void unbracedIfInsideBracedBlock() {
        String out = DRLFormatter.format(rule(
                "    if( $o.isActive() ) {\n    if( $o.isUrgent() )\n    expedite( $o );\n    ship( $o );\n    }"));

        assertThat(out).contains(
                "    if ( $o.isActive() ) {\n      if ( $o.isUrgent() )\n        expedite( $o );\n      ship( $o );\n    }\n");
        assertStable(out);
    }

    // ── 8. Allman-style next-line opening brace (Copilot Finding 1) ──────────

    @Test
    void allmanStyleBracedIfNextLineBrace() {
        String out = DRLFormatter.format(rule(
                "    if( $o.isUrgent() )\n    {\n    expedite( $o );\n    }\n    afterChain();"));

        assertThat(out).contains(
                "    if ( $o.isUrgent() )\n    {\n      expedite( $o );\n    }\n    afterChain();\n");
        assertStable(out);
    }

    @Test
    void allmanStyleBracedElseNextLineBrace() {
        String out = DRLFormatter.format(rule(
                "    if( $o.isUrgent() )\n    {\n    expedite( $o );\n    }\n"
                + "    else\n    {\n    hold( $o );\n    }\n    afterChain();"));

        assertThat(out).contains(
                "    if ( $o.isUrgent() )\n    {\n      expedite( $o );\n    }\n"
                + "    else\n    {\n      hold( $o );\n    }\n    afterChain();\n");
        assertStable(out);
    }

    // ── 9. Retain outer context through nested braced bodies (Copilot Finding 2)

    @Test
    void nestedBracedIfInsideUnbracedIf() {
        String out = DRLFormatter.format(rule(
                "    if( $o.isActive() )\n    if( $o.isUrgent() ) {\n    expedite( $o );\n    }\n    afterChain();"));

        assertThat(out).contains(
                "    if ( $o.isActive() )\n      if ( $o.isUrgent() ) {\n        expedite( $o );\n      }\n    afterChain();\n");
        assertStable(out);
    }

    // ── 10. Restore depth for all completed conditionals (Copilot Finding 3) ──

    @Test
    void nestedUnbracedIfElseRestoresDepthToRoot() {
        String out = DRLFormatter.format(rule(
                "    if( $o.isActive() )\n    if( $o.isUrgent() )\n    expedite( $o );\n"
                + "    else\n    hold( $o );\n    afterChain();"));

        assertThat(out).contains(
                "    if ( $o.isActive() )\n      if ( $o.isUrgent() )\n        expedite( $o );\n"
                + "      else\n        hold( $o );\n    afterChain();\n");
        assertStable(out);
    }

    // ── 11. Unbraced loops (for and while) ───────────────────────────────────

    @Test
    void unbracedForLoopIndentsBody() {
        String out = DRLFormatter.format(rule(
                "    for( Object item : $o.getItems() )\n    process( item );\n    afterChain();"));

        assertThat(out).contains(
                "    for ( Object item : $o.getItems() )\n      process( item );\n    afterChain();\n");
        assertStable(out);
    }

    @Test
    void unbracedWhileLoopIndentsBody() {
        String out = DRLFormatter.format(rule(
                "    while( iter.hasNext() )\n    iter.next();\n    afterChain();"));

        assertThat(out).contains(
                "    while ( iter.hasNext() )\n      iter.next();\n    afterChain();\n");
        assertStable(out);
    }

    @Test
    void nestedUnbracedForInsideIf() {
        String out = DRLFormatter.format(rule(
                "    if( $o.isActive() )\n    for( Object item : $o.getItems() )\n    process( item );\n    afterChain();"));

        assertThat(out).contains(
                "    if ( $o.isActive() )\n      for ( Object item : $o.getItems() )\n        process( item );\n    afterChain();\n");
        assertStable(out);
    }

    // ── 12. Deeper nested braced/Allman combinations ─────────────────────────

    @Test
    void nestedAllmanBracedIfInsideUnbracedIf() {
        String out = DRLFormatter.format(rule(
                "    if( $o.isActive() )\n    if( $o.isUrgent() )\n    {\n    expedite( $o );\n    }\n    afterChain();"));

        assertThat(out).contains(
                "    if ( $o.isActive() )\n      if ( $o.isUrgent() )\n      {\n        expedite( $o );\n      }\n    afterChain();\n");
        assertStable(out);
    }

    @Test
    void unbracedIfInsideNestedBracedBlockKeepsBlockDepth() {
        String out = DRLFormatter.format(rule(
                "    if( $o.isActive() )\n    if( $o.isUrgent() ) {\n    if( $o.isVip() )\n    expedite( $o );\n    notify( $o );\n    }\n    afterChain();"));

        assertThat(out).contains(
                "    if ( $o.isActive() )\n      if ( $o.isUrgent() ) {\n        if ( $o.isVip() )\n          expedite( $o );\n        notify( $o );\n      }\n    afterChain();\n");
        assertStable(out);
    }

    @Test
    void bracedIfElseInsideUnbracedIfRetainsOuterContext() {
        String out = DRLFormatter.format(rule(
                "    if( $o.isActive() )\n    if( $o.isUrgent() ) {\n    expedite( $o );\n    } else {\n    hold( $o );\n    }\n    afterChain();"));

        assertThat(out).contains(
                "    if ( $o.isActive() )\n      if ( $o.isUrgent() ) {\n        expedite( $o );\n      } else {\n        hold( $o );\n      }\n    afterChain();\n");
        assertStable(out);
    }
}
