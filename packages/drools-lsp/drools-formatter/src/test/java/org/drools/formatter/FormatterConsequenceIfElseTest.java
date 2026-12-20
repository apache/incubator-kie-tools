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
 * {@code for}, {@code while}, {@code do}, {@code switch}, {@code try}/{@code catch}/
 * {@code finally}, {@code synchronized}) in a DRL consequence are indented following
 * standard Java rules: the single-statement body sits one level in from its header, a
 * trailing clause ({@code else}, {@code catch}, {@code finally}, {@code while} of a
 * do-while) aligns back to the depth of the header it binds to, and following sibling
 * statements return to the enclosing base indentation depth.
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

    // ── 8. Allman-style next-line opening brace ──────────────────────────────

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

    // ── 9. Nested braced body keeps the enclosing unbraced context ───────────

    @Test
    void nestedBracedIfInsideUnbracedIf() {
        String out = DRLFormatter.format(rule(
                "    if( $o.isActive() )\n    if( $o.isUrgent() ) {\n    expedite( $o );\n    }\n    afterChain();"));

        assertThat(out).contains(
                "    if ( $o.isActive() )\n      if ( $o.isUrgent() ) {\n        expedite( $o );\n      }\n    afterChain();\n");
        assertStable(out);
    }

    // ── 10. Depth restored after nested unbraced if/else completes ───────────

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

    // ── 13. Next-line else after a braced if binds to that if ────────────────

    @Test
    void elseOnNextLineAfterBracedIfBindsToThatIf() {
        String out = DRLFormatter.format(rule(
                "    if( $o.isActive() )\n    if( $o.isUrgent() ) {\n    expedite( $o );\n    }\n"
                + "    else\n    hold( $o );\n    afterChain();"));

        assertThat(out).contains(
                "    if ( $o.isActive() )\n      if ( $o.isUrgent() ) {\n        expedite( $o );\n      }\n"
                + "      else\n        hold( $o );\n    afterChain();\n");
        assertStable(out);
    }

    // ── 14. Next-line catch/finally align with their try ─────────────────────

    @Test
    void catchOnNextLineAlignsWithTry() {
        String out = DRLFormatter.format(rule(
                "    for( Object item : $o.getItems() )\n    try {\n    process( item );\n    }\n"
                + "    catch( Exception e ) {\n    log( e );\n    }\n    afterChain();"));

        assertThat(out).contains(
                "    for ( Object item : $o.getItems() )\n      try {\n        process( item );\n      }\n"
                + "      catch ( Exception e ) {\n        log( e );\n      }\n    afterChain();\n");
        assertStable(out);
    }

    @Test
    void finallyOnNextLineAlignsWithTry() {
        String out = DRLFormatter.format(rule(
                "    if( $o.isActive() )\n    try {\n    work();\n    }\n"
                + "    catch( Exception e ) {\n    recover( e );\n    }\n"
                + "    finally {\n    cleanup();\n    }\n    afterChain();"));

        assertThat(out).contains(
                "    if ( $o.isActive() )\n      try {\n        work();\n      }\n"
                + "      catch ( Exception e ) {\n        recover( e );\n      }\n"
                + "      finally {\n        cleanup();\n      }\n    afterChain();\n");
        assertStable(out);
    }

    // ── 15. Next-line else after a braced loop binds to the enclosing if ─────

    @Test
    void elseOnNextLineAfterBracedLoopBindsToEnclosingIf() {
        String out = DRLFormatter.format(rule(
                "    if( $o.isActive() )\n    for( Object item : $o.getItems() ) {\n    process( item );\n    }\n"
                + "    else\n    skip();\n    afterChain();"));

        assertThat(out).contains(
                "    if ( $o.isActive() )\n      for ( Object item : $o.getItems() ) {\n        process( item );\n      }\n"
                + "    else\n      skip();\n    afterChain();\n");
        assertStable(out);
    }

    // ── 16. do-while and switch as unbraced bodies ───────────────────────────

    @Test
    void unbracedDoIndentsBodyAndWhileStaysAtDoDepth() {
        String out = DRLFormatter.format(rule(
                "    do\n    iterate();\n    while( iter.hasNext() );\n    afterChain();"));

        assertThat(out).contains(
                "    do\n      iterate();\n    while ( iter.hasNext() );\n    afterChain();\n");
        assertStable(out);
    }

    @Test
    void switchAsUnbracedBodyIndentsNextLineBlock() {
        String out = DRLFormatter.format(rule(
                "    if( $o.isActive() )\n    switch( $o.getKind() )\n    {\n    case 1:\n    ship( $o );\n    }\n    afterChain();"));

        assertThat(out).contains(
                "    if ( $o.isActive() )\n      switch ( $o.getKind() )\n      {\n        case 1:\n          ship( $o );\n      }\n    afterChain();\n");
        assertStable(out);
    }

    @Test
    void synchronizedAsUnbracedBodyIndentsBlock() {
        String out = DRLFormatter.format(rule(
                "    if( $o.isActive() )\n    synchronized( $o ) {\n    work();\n    }\n    afterChain();"));

        assertThat(out).contains(
                "    if ( $o.isActive() )\n      synchronized ( $o ) {\n        work();\n      }\n    afterChain();\n");
        assertStable(out);
    }

    // ── 17. Unbraced headers with non-control blocks (modify, bare block) ─────

    @Test
    void unbracedIfWithModifyBlockRestoresDepthForSiblingAndElse() {
        String out = DRLFormatter.format(rule(
                "    if( $o.isActive() )\n    modify( $o ) {\n    setProcessed( true );\n    }\n    afterChain();"));

        assertThat(out).contains(
                "    if ( $o.isActive() )\n      modify( $o ) {\n        setProcessed( true );\n      }\n    afterChain();\n");
        assertStable(out);

        String withElse = DRLFormatter.format(rule(
                "    if( $o.isActive() )\n    modify( $o ) {\n    setProcessed( true );\n    }\n"
                + "    else\n    hold( $o );\n    afterChain();"));

        assertThat(withElse).contains(
                "    if ( $o.isActive() )\n      modify( $o ) {\n        setProcessed( true );\n      }\n"
                + "    else\n      hold( $o );\n    afterChain();\n");
        assertStable(withElse);
    }

    @Test
    void unbracedIfWithAnonymousClassBlockRestoresDepth() {
        String out = DRLFormatter.format(rule(
                "    if( $o.isActive() )\n    Runnable r = new Runnable() {\n"
                + "    public void run() {\n    expedite( $o );\n    }\n    };\n    afterChain();"));

        assertThat(out).contains(
                "    if ( $o.isActive() )\n      Runnable r = new Runnable() {\n"
                + "        public void run() {\n          expedite( $o );\n        }\n      };\n    afterChain();\n");
        assertStable(out);
    }

    @Test
    void unbracedIfWithInnerUnbracedIfInsideBracedLoopRestoresOuterDepth() {
        String out = DRLFormatter.format(rule(
                "    if( $o.isActive() )\n    for( Object item : $o.getItems() ) {\n"
                + "    if( item != null )\n    process( item );\n    }\n    afterChain();"));

        assertThat(out).contains(
                "    if ( $o.isActive() )\n      for ( Object item : $o.getItems() ) {\n"
                + "        if ( item != null )\n          process( item );\n      }\n    afterChain();\n");
        assertStable(out);
    }

    // ── 18. Trailing braced body inside unbraced header does not leak ────────

    @Test
    void trailingBracedBodyInUnbracedIfDoesNotLeakDepthIntoNextRule() {
        String input = "package p;\n\n"
                + "rule R1\n  when\n    $o : Order()\n  then\n"
                + "    if( $o.isActive() )\n    for( Object item : $o.getItems() ) {\n    process( item );\n    }\n"
                + "end\n\n"
                + "rule R2\n  when\n    $o : Order()\n  then\n    ship( $o );\nend\n";

        String out = DRLFormatter.format(input);

        assertThat(out).isEqualTo("package p;\n\n"
                + "rule R1\n  when\n    $o: Order()\n  then\n"
                + "    if ( $o.isActive() )\n"
                + "      for ( Object item : $o.getItems() ) {\n"
                + "        process( item );\n"
                + "      }\n"
                + "end\n\n"
                + "rule R2\n  when\n    $o: Order()\n  then\n"
                + "    ship( $o );\n"
                + "end\n");
        assertStable(out);
    }

    @Test
    void trailingModifyBlockInUnbracedIfDoesNotLeakDepthIntoNextRule() {
        String input = "package p;\n\n"
                + "rule R1\n  when\n    $o : Order()\n  then\n"
                + "    if( $o.isActive() )\n    modify( $o ) {\n    setProcessed( true );\n    }\n"
                + "end\n\n"
                + "rule R2\n  when\n    $o : Order()\n  then\n    ship( $o );\nend\n";

        String out = DRLFormatter.format(input);

        assertThat(out).isEqualTo("package p;\n\n"
                + "rule R1\n  when\n    $o: Order()\n  then\n"
                + "    if ( $o.isActive() )\n"
                + "      modify( $o ) {\n"
                + "        setProcessed( true );\n"
                + "      }\n"
                + "end\n\n"
                + "rule R2\n  when\n    $o: Order()\n  then\n"
                + "    ship( $o );\n"
                + "end\n");
        assertStable(out);
    }

    // ── 19. Long control-flow condition wrapping (> lineLength) ──────────────

    @Test
    void wrapsLongBracedIfConditionAtTopLevelBooleanOperators() {
        String out = DRLFormatter.format(rule(
                "    if( veryLongConditionOne() && veryLongConditionTwo() && veryLongConditionThree() || veryLongConditionFour() ) {\n"
                + "    doSomething();\n"
                + "    }"));

        assertThat(out).contains(
                "    if ( veryLongConditionOne()\n"
                + "        && veryLongConditionTwo()\n"
                + "        && veryLongConditionThree()\n"
                + "        || veryLongConditionFour() ) {\n"
                + "      doSomething();\n"
                + "    }\n");
        assertThat(DRLFormatter.formatChecked(out).refused()).isFalse();
        assertStable(out);
    }

    @Test
    void wrapsLongUnbracedIfAndElseIfConditions() {
        String out = DRLFormatter.format(rule(
                "    if( veryLongConditionOne() && veryLongConditionTwo() && veryLongConditionThree() && veryLongConditionFour() )\n"
                + "    doSomething();\n"
                + "    else if( anotherVeryLongConditionOne() || anotherVeryLongConditionTwo() || anotherVeryLongConditionThree() )\n"
                + "    doOther();\n"
                + "    else\n"
                + "    doDefault();\n"
                + "    afterChain();"));

        assertThat(out).contains(
                "    if ( veryLongConditionOne()\n"
                + "        && veryLongConditionTwo()\n"
                + "        && veryLongConditionThree()\n"
                + "        && veryLongConditionFour() )\n"
                + "      doSomething();\n"
                + "    else if ( anotherVeryLongConditionOne()\n"
                + "        || anotherVeryLongConditionTwo()\n"
                + "        || anotherVeryLongConditionThree() )\n"
                + "      doOther();\n"
                + "    else\n"
                + "      doDefault();\n"
                + "    afterChain();\n");
        assertThat(DRLFormatter.formatChecked(out).refused()).isFalse();
        assertStable(out);
    }

    @Test
    void wrapsLongConditionWithAllmanNextLineBrace() {
        String out = DRLFormatter.format(rule(
                "    if( veryLongConditionOne() && veryLongConditionTwo() && veryLongConditionThree() && veryLongConditionFour() )\n"
                + "    {\n"
                + "    doSomething();\n"
                + "    }\n"
                + "    afterChain();"));

        assertThat(out).contains(
                "    if ( veryLongConditionOne()\n"
                + "        && veryLongConditionTwo()\n"
                + "        && veryLongConditionThree()\n"
                + "        && veryLongConditionFour() )\n"
                + "    {\n"
                + "      doSomething();\n"
                + "    }\n"
                + "    afterChain();\n");
        assertThat(DRLFormatter.formatChecked(out).refused()).isFalse();
        assertStable(out);
    }

    @Test
    void wrapsLongWhileForAndDoWhileConditions() {
        String whileOut = DRLFormatter.format(rule(
                "    while( veryLongConditionOne() && veryLongConditionTwo() && veryLongConditionThree() && veryLongConditionFour() )\n"
                + "    step();"));

        assertThat(whileOut).contains(
                "    while ( veryLongConditionOne()\n"
                + "        && veryLongConditionTwo()\n"
                + "        && veryLongConditionThree()\n"
                + "        && veryLongConditionFour() )\n"
                + "      step();\n");
        assertStable(whileOut);

        String forOut = DRLFormatter.format(rule(
                "    for( int i = 0; i < maxCount && veryLongConditionOne( i ) && veryLongConditionTwo( i ) && veryLongConditionThree( i ); i++ ) {\n"
                + "    step( i );\n"
                + "    }"));

        assertThat(forOut).contains(
                "    for ( int i = 0; i < maxCount\n"
                + "        && veryLongConditionOne( i )\n"
                + "        && veryLongConditionTwo( i )\n"
                + "        && veryLongConditionThree( i ); i++ ) {\n"
                + "      step( i );\n"
                + "    }\n");
        assertStable(forOut);

        String doWhileOut = DRLFormatter.format(rule(
                "    do {\n"
                + "    iterate();\n"
                + "    } while( veryLongConditionOne() && veryLongConditionTwo() && veryLongConditionThree() && veryLongConditionFour() );"));

        assertThat(doWhileOut).contains(
                "    do {\n"
                + "      iterate();\n"
                + "    } while ( veryLongConditionOne()\n"
                + "        && veryLongConditionTwo()\n"
                + "        && veryLongConditionThree()\n"
                + "        && veryLongConditionFour() );\n");
        assertStable(doWhileOut);
    }

    @Test
    void wrapsLongSwitchCatchAndSynchronizedHeaders() {
        String switchOut = DRLFormatter.format(rule(
                "    switch( $o.computeRoutingKey( veryLongArgumentOne, veryLongArgumentTwo, veryLongArgumentThree, veryLongArgumentFour ) ) {\n"
                + "    case 1:\n"
                + "    ship( $o );\n"
                + "    break;\n"
                + "    }"));

        assertThat(switchOut).contains(
                "    switch ( $o.computeRoutingKey(\n"
                + "        veryLongArgumentOne,\n"
                + "        veryLongArgumentTwo,\n"
                + "        veryLongArgumentThree,\n"
                + "        veryLongArgumentFour\n"
                + "    ) ) {\n"
                + "      case 1:\n"
                + "        ship( $o );\n"
                + "        break;\n"
                + "    }\n");
        assertStable(switchOut);

        String catchOut = DRLFormatter.format(rule(
                "    try {\n"
                + "    work();\n"
                + "    } catch( VeryLongFirstCustomExceptionType | VeryLongSecondCustomExceptionType | VeryLongThirdCustomExceptionType e ) {\n"
                + "    recover( e );\n"
                + "    }"));

        assertThat(catchOut).contains(
                "    try {\n"
                + "      work();\n"
                + "    } catch ( VeryLongFirstCustomExceptionType\n"
                + "        | VeryLongSecondCustomExceptionType\n"
                + "        | VeryLongThirdCustomExceptionType e ) {\n"
                + "      recover( e );\n"
                + "    }\n");
        assertThat(DRLFormatter.formatChecked(catchOut).refused()).isFalse();
        assertStable(catchOut);

        String singleCatchOut = DRLFormatter.format(rule(
                "    try {\n"
                + "    work();\n"
                + "    } catch( VeryLongPackageNameForAnException.VeryLongSingleCustomExceptionClassNameThatExceedsTheLineLengthLimit e ) {\n"
                + "    recover( e );\n"
                + "    }"));

        assertThat(singleCatchOut).contains(
                "    try {\n"
                + "      work();\n"
                + "    } catch ( VeryLongPackageNameForAnException.VeryLongSingleCustomExceptionClassNameThatExceedsTheLineLengthLimit e ) {\n"
                + "      recover( e );\n"
                + "    }\n");
        assertStable(singleCatchOut);

        String syncOut = DRLFormatter.format(rule(
                "    synchronized( $o.resolveLockTarget( veryLongArgumentOne, veryLongArgumentTwo, veryLongArgumentThree, veryLongArgumentFour ) ) {\n"
                + "    work();\n"
                + "    }"));

        assertThat(syncOut).contains(
                "    synchronized ( $o.resolveLockTarget(\n"
                + "        veryLongArgumentOne,\n"
                + "        veryLongArgumentTwo,\n"
                + "        veryLongArgumentThree,\n"
                + "        veryLongArgumentFour\n"
                + "    ) ) {\n"
                + "      work();\n"
                + "    }\n");
        assertStable(syncOut);
    }

    @Test
    void preservesInnerCallWrappingInsideWrappedCondition() {
        String out = DRLFormatter.format(rule(
                "    if( $o.isActive() && $o.hasMatchingItems( veryLongArgumentOne, veryLongArgumentTwo, veryLongArgumentThree, veryLongArgumentFour ) ) {\n"
                + "    doSomething();\n"
                + "    }"));

        assertThat(out).contains(
                "    if ( $o.isActive()\n"
                + "        && $o.hasMatchingItems(\n"
                + "          veryLongArgumentOne,\n"
                + "          veryLongArgumentTwo,\n"
                + "          veryLongArgumentThree,\n"
                + "          veryLongArgumentFour\n"
                + "        ) ) {\n"
                + "      doSomething();\n"
                + "    }\n");
        assertThat(DRLFormatter.formatChecked(out).refused()).isFalse();
        assertStable(out);
    }

    @Test
    void fallbackWhenNoTopLevelBooleanOperatorKeepsClosingParenOnLastLineAndWrapsInnerCall() {
        String braced = DRLFormatter.format(rule(
                "    if( $o.hasMatchingItems( veryLongArgumentOne, veryLongArgumentTwo, veryLongArgumentThree, veryLongArgumentFour ) ) {\n"
                + "    doSomething();\n"
                + "    }"));

        assertThat(braced).contains(
                "    if ( $o.hasMatchingItems(\n"
                + "        veryLongArgumentOne,\n"
                + "        veryLongArgumentTwo,\n"
                + "        veryLongArgumentThree,\n"
                + "        veryLongArgumentFour\n"
                + "    ) ) {\n"
                + "      doSomething();\n"
                + "    }\n");
        assertStable(braced);

        String unbraced = DRLFormatter.format(rule(
                "    if( $o.hasMatchingItems( veryLongArgumentOne, veryLongArgumentTwo, veryLongArgumentThree, veryLongArgumentFour ) )\n"
                + "    doSomething();"));

        assertThat(unbraced).contains(
                "    if ( $o.hasMatchingItems(\n"
                + "        veryLongArgumentOne,\n"
                + "        veryLongArgumentTwo,\n"
                + "        veryLongArgumentThree,\n"
                + "        veryLongArgumentFour\n"
                + "    ) )\n"
                + "      doSomething();\n");
        assertStable(unbraced);

        String firstOperandFor = DRLFormatter.format(rule(
                "    for( Item item : $o.findMatchingItems( veryLongArgumentOne, veryLongArgumentTwo, veryLongArgumentThree, veryLongArgumentFour ) ) {\n"
                + "    process( item );\n"
                + "    }"));

        assertThat(firstOperandFor).contains(
                "    for ( Item item : $o.findMatchingItems(\n"
                + "        veryLongArgumentOne,\n"
                + "        veryLongArgumentTwo,\n"
                + "        veryLongArgumentThree,\n"
                + "        veryLongArgumentFour\n"
                + "    ) ) {\n"
                + "      process( item );\n"
                + "    }\n");
        assertStable(firstOperandFor);
    }

    @Test
    void onlyBreaksTopLevelBooleanOperatorsAndRespectsParenPaddingOption() {
        String nestedGroup = DRLFormatter.format(rule(
                "    if( ( $o.isActive() || $o.isPending() ) && veryLongConditionTwo() && veryLongConditionThree() && veryLongConditionFour() ) {\n"
                + "    doSomething();\n"
                + "    }"));

        assertThat(nestedGroup).contains(
                "    if ( ( $o.isActive() || $o.isPending() )\n"
                + "        && veryLongConditionTwo()\n"
                + "        && veryLongConditionThree()\n"
                + "        && veryLongConditionFour() ) {\n"
                + "      doSomething();\n"
                + "    }\n");
        assertStable(nestedGroup);

        FormatterOptions tightParens = new FormatterOptions(
                2, true, 110, FormatterOptions.LineEndings.PRESERVE, false, false, true, true,
                FormatterOptions.HeaderMetadata.INDENTED);
        String tightOut = DRLFormatter.format(rule(
                "    if (veryLongConditionOne() && veryLongConditionTwo() && veryLongConditionThree() && veryLongConditionFour()) {\n"
                + "    doSomething();\n"
                + "    }"), tightParens);

        assertThat(tightOut).contains(
                "    if (veryLongConditionOne()\n"
                + "        && veryLongConditionTwo()\n"
                + "        && veryLongConditionThree()\n"
                + "        && veryLongConditionFour()) {\n"
                + "      doSomething();\n"
                + "    }\n");
        assertThat(DRLFormatter.format(tightOut, tightParens)).isEqualTo(tightOut);
    }

    @Test
    void sameLineBodyAfterControlHeaderRemainsIdempotent() {
        String shortHeaderCompactBody = DRLFormatter.format(rule(
                "    if( $a != null && $b != null ) { insert( new VeryLongFactTypeName( argumentNumberOne, argumentNumberTwo, argumentNumberThree ) ); }"));

        assertThat(shortHeaderCompactBody).contains(
                "    if ( $a != null && $b != null ) {\n"
                + "      insert( new VeryLongFactTypeName( argumentNumberOne, argumentNumberTwo, argumentNumberThree ) );\n"
                + "    }\n");
        assertStable(shortHeaderCompactBody);

        String shortHeaderLongBody = DRLFormatter.format(rule(
                "    if( $a != null && $b != null ) { insert( new VeryLongFactTypeName( argumentNumberOne, argumentNumberTwo, argumentNumberThree, argumentNumberFour ) ); }"));

        assertThat(shortHeaderLongBody).contains(
                "    if ( $a != null && $b != null ) {\n"
                + "      insert(\n"
                + "        new VeryLongFactTypeName(\n"
                + "          argumentNumberOne,\n"
                + "          argumentNumberTwo,\n"
                + "          argumentNumberThree,\n"
                + "          argumentNumberFour\n"
                + "        )\n"
                + "      );\n"
                + "    }\n");
        assertStable(shortHeaderLongBody);

        String longHeaderCompactBody = DRLFormatter.format(rule(
                "    if( veryLongConditionOne() && veryLongConditionTwo() && veryLongConditionThree() && $o.someVeryLongPredicateName() ) { insert( new VeryLongFactTypeName( argumentNumberOne, argumentNumberTwo ) ); }"));

        assertThat(longHeaderCompactBody).contains(
                "    if ( veryLongConditionOne()\n"
                + "        && veryLongConditionTwo()\n"
                + "        && veryLongConditionThree()\n"
                + "        && $o.someVeryLongPredicateName() ) {\n"
                + "      insert( new VeryLongFactTypeName( argumentNumberOne, argumentNumberTwo ) );\n"
                + "    }\n");
        assertStable(longHeaderCompactBody);

        String longHeaderLongBody = DRLFormatter.format(rule(
                "    if( veryLongConditionOne() && veryLongConditionTwo() && veryLongConditionThree() && $o.someVeryLongPredicateName() ) { insert( new VeryLongFactTypeName( argumentNumberOne, argumentNumberTwo, argumentNumberThree, argumentNumberFour ) ); }"));

        assertThat(longHeaderLongBody).contains(
                "    if ( veryLongConditionOne()\n"
                + "        && veryLongConditionTwo()\n"
                + "        && veryLongConditionThree()\n"
                + "        && $o.someVeryLongPredicateName() ) {\n"
                + "      insert(\n"
                + "        new VeryLongFactTypeName(\n"
                + "          argumentNumberOne,\n"
                + "          argumentNumberTwo,\n"
                + "          argumentNumberThree,\n"
                + "          argumentNumberFour\n"
                + "        )\n"
                + "      );\n"
                + "    }\n");
        assertStable(longHeaderLongBody);
    }

    @Test
    void wrapsLongParenthesizedBooleanGroupsFurtherInThanTopLevel() {
        String grouped = DRLFormatter.format(rule(
                "    if( ( $o.getStatus().equals( OrderStatus.PENDING_REVIEW.code() ) || $o.getStatus().equals( OrderStatus.AWAITING_PAYMENT.code() ) ) && $o.getRegion().equals( SalesRegion.EUROPE.code() ) && $o.isActive() ) {\n"
                + "    ship( $o );\n"
                + "    }"));

        assertThat(grouped).contains(
                "    if ( ( $o.getStatus().equals( OrderStatus.PENDING_REVIEW.code() )\n"
                + "          || $o.getStatus().equals( OrderStatus.AWAITING_PAYMENT.code() ) )\n"
                + "        && $o.getRegion().equals( SalesRegion.EUROPE.code() )\n"
                + "        && $o.isActive() ) {\n"
                + "      ship( $o );\n"
                + "    }\n");
        assertStable(grouped);

        String negated = DRLFormatter.format(rule(
                "    if( !( veryLongConditionOne() && veryLongConditionTwo() && veryLongConditionThree() && veryLongConditionFour() ) ) {\n"
                + "    ship( $o );\n"
                + "    }"));

        assertThat(negated).contains(
                "    if ( ! ( veryLongConditionOne()\n"
                + "          && veryLongConditionTwo()\n"
                + "          && veryLongConditionThree()\n"
                + "          && veryLongConditionFour() ) ) {\n"
                + "      ship( $o );\n"
                + "    }\n");
        assertStable(negated);
    }

    @Test
    void wrapsUnspacedBooleanAndCatchOperators() {
        String unspacedIf = DRLFormatter.format(rule(
                "    if( veryLongConditionOne()&&veryLongConditionTwo()&&veryLongConditionThree()&&veryLongConditionFour() ) {\n"
                + "    doSomething();\n"
                + "    }"));

        assertThat(unspacedIf).contains(
                "    if ( veryLongConditionOne()\n"
                + "        && veryLongConditionTwo()\n"
                + "        && veryLongConditionThree()\n"
                + "        && veryLongConditionFour() ) {\n"
                + "      doSomething();\n"
                + "    }\n");
        assertThat(DRLFormatter.formatChecked(unspacedIf).refused()).isFalse();
        assertStable(unspacedIf);

        String unspacedCatch = DRLFormatter.format(rule(
                "    try {\n"
                + "    work();\n"
                + "    } catch( VeryLongFirstCustomExceptionType|VeryLongSecondCustomExceptionType|VeryLongThirdCustomExceptionType e ) {\n"
                + "    recover( e );\n"
                + "    }"));

        assertThat(unspacedCatch).contains(
                "    try {\n"
                + "      work();\n"
                + "    } catch ( VeryLongFirstCustomExceptionType\n"
                + "        | VeryLongSecondCustomExceptionType\n"
                + "        | VeryLongThirdCustomExceptionType e ) {\n"
                + "      recover( e );\n"
                + "    }\n");
        assertThat(DRLFormatter.formatChecked(unspacedCatch).refused()).isFalse();
        assertStable(unspacedCatch);
    }

    @Test
    void ignoresBracketsTernaryAndComparisonGreaterThanInsideConditions() {
        String bracketed = DRLFormatter.format(rule(
                "    if( flags[ veryLongIndexOne > 0 && veryLongIndexTwo > 0 ? 1 : 0 ] && veryLongConditionTwo() && veryLongConditionThree() ) {\n"
                + "    doSomething();\n"
                + "    }"));

        assertThat(bracketed).contains(
                "    if ( flags[veryLongIndexOne > 0 && veryLongIndexTwo > 0 ? 1 : 0]\n"
                + "        && veryLongConditionTwo()\n"
                + "        && veryLongConditionThree() ) {\n"
                + "      doSomething();\n"
                + "    }\n");
        assertStable(bracketed);

        String ternary = DRLFormatter.format(rule(
                "    if( useFallback ? veryLongConditionOne() && veryLongConditionTwo() : veryLongConditionThree() && veryLongConditionFour() ) {\n"
                + "    doSomething();\n"
                + "    }"));

        assertThat(ternary).contains(
                "    if ( useFallback ? veryLongConditionOne() && veryLongConditionTwo() : veryLongConditionThree() && veryLongConditionFour() ) {\n"
                + "      doSomething();\n"
                + "    }\n");
        assertStable(ternary);

        String comparison = DRLFormatter.format(rule(
                "    if( $o.getAmount() > ( veryLongExpressionOne + veryLongExpressionTwo + veryLongExpressionThree + veryLongExpressionFour ) ) {\n"
                + "    doSomething();\n"
                + "    }"));

        assertThat(comparison).contains(
                "    if ( $o.getAmount() > ( veryLongExpressionOne + veryLongExpressionTwo + veryLongExpressionThree + veryLongExpressionFour ) ) {\n"
                + "      doSomething();\n"
                + "    }\n");
        assertStable(comparison);
    }

    @Test
    void plainLongCallChainDoesNotBreakEmptyParens() {
        String out = DRLFormatter.format(rule(
                "    String code = $o.getCustomer().getPrimaryAddress().getDestinationCountry().getIsoRegionCode().trim().toUpperCase();"));

        assertThat(out).contains(
                "    String code = $o.getCustomer().getPrimaryAddress().getDestinationCountry().getIsoRegionCode().trim().toUpperCase();\n");
        assertStable(out);
    }
}
