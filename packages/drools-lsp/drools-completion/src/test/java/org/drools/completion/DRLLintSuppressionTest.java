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

package org.drools.completion;

import java.util.HashMap;
import java.util.List;
import java.util.Map;

import org.eclipse.lsp4j.Diagnostic;
import org.eclipse.lsp4j.DiagnosticSeverity;
import org.eclipse.lsp4j.TextEdit;
import org.junit.jupiter.api.AfterEach;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;

import static org.assertj.core.api.Assertions.assertThat;

class DRLLintSuppressionTest {

    private static final List<String> LINT_PROPERTIES = List.of(
            "drools.lsp.lint.missingEnd",
            "drools.lsp.lint.missingSeparator",
            "drools.lsp.lint.missingSemicolon",
            "drools.lsp.lint.unbalancedParens",
            "drools.lsp.lint.unknownTypes",
            "drools.lsp.lint.mvelPropertyAccess",
            "drools.lsp.lint.deprecated"
    );

    private final Map<String, String> originalProperties = new HashMap<>();

    @BeforeEach
    void saveAndClearProperties() {
        originalProperties.clear();
        for (String key : LINT_PROPERTIES) {
            originalProperties.put(key, System.getProperty(key));
            System.clearProperty(key);
        }
    }

    @AfterEach
    void restoreProperties() {
        for (String key : LINT_PROPERTIES) {
            String original = originalProperties.get(key);
            if (original == null) {
                System.clearProperty(key);
            } else {
                System.setProperty(key, original);
            }
        }
    }

    @Test
    void stableDiagnosticCodesAssigned() {
        String missingEnd = """
                rule "Unclosed"
                when
                then
                """;
        List<Diagnostic> endDiags = DRLLintHelper.lint(missingEnd);
        assertThat(endDiags).hasSize(1);
        assertThat(endDiags.get(0).getCode().getLeft()).isEqualTo(DRLLintHelper.CODE_MISSING_END);

        String missingSep = """
                rule "Sep"
                when
                  Person(
                    name == "A"
                    age > 20
                  )
                then
                end
                """;
        List<Diagnostic> sepDiags = DRLLintHelper.lint(missingSep);
        assertThat(sepDiags).hasSize(1);
        assertThat(sepDiags.get(0).getCode().getLeft()).isEqualTo(DRLLintHelper.CODE_MISSING_SEPARATOR);

        String missingSemi = """
                rule "Semi"
                when
                then
                  insert(new Person())
                end
                """;
        List<Diagnostic> semiDiags = DRLLintHelper.lint(missingSemi);
        assertThat(semiDiags).hasSize(1);
        assertThat(semiDiags.get(0).getCode().getLeft()).isEqualTo(DRLLintHelper.CODE_MISSING_SEMICOLON);

        String unclosedParen = """
                rule "Paren"
                when
                  Person( (age > 20 )
                then
                end
                """;
        List<Diagnostic> parenDiags = DRLLintHelper.lint(unclosedParen);
        assertThat(parenDiags).hasSize(1);
        assertThat(parenDiags.get(0).getCode().getLeft()).isEqualTo(DRLLintHelper.CODE_UNBALANCED_PARENS);

        System.setProperty("drools.lsp.lint.mvelPropertyAccess", "warning");
        String mvel = """
                rule "Mvel"
                when
                  Person( getName() == "John" )
                then
                end
                """;
        List<Diagnostic> mvelDiags = DRLLintHelper.lint(mvel);
        assertThat(mvelDiags).hasSize(1);
        assertThat(mvelDiags.get(0).getCode().getLeft()).isEqualTo(DRLLintHelper.CODE_MVEL_PROPERTY_ACCESS);
    }

    @Test
    void disableFile_wildcardDropsAllLintDiagnostics() {
        String text = """
                // @drl-lsp-lint:disable-file
                rule "A"
                when
                  Person(
                    name == "A"
                    age > 20
                  )
                then
                  insert(new Person())
                end
                """;

        List<Diagnostic> diags = DRLLintHelper.lint(text);
        assertThat(diags).isEmpty();
    }

    @Test
    void disableFile_specificCodeDropsOnlyTargetedDiagnostic() {
        String text = """
                // @drl-lsp-lint:disable-file missing-semicolon
                rule "A"
                when
                  Person(
                    name == "A"
                    age > 20
                  )
                then
                  insert(new Person())
                end
                """;

        List<Diagnostic> diags = DRLLintHelper.lint(text);
        assertThat(diags).hasSize(1);
        assertThat(diags.get(0).getCode().getLeft()).isEqualTo(DRLLintHelper.CODE_MISSING_SEPARATOR);
    }

    @Test
    void disableFile_multipleCodes() {
        String text = """
                // @drl-lsp-lint:disable-file missing-semicolon, missing-separator
                rule "A"
                when
                  Person(
                    name == "A"
                    age > 20
                  )
                then
                  insert(new Person())
                end
                """;

        List<Diagnostic> diags = DRLLintHelper.lint(text);
        assertThat(diags).isEmpty();
    }

    @Test
    void disableLine_wildcardDropsLineDiagnostics() {
        String text = """
                rule "A"
                when
                then
                  insert(new Person()) // @drl-lsp-lint:disable-line
                  update(new Person())
                end
                """;

        List<Diagnostic> diags = DRLLintHelper.lint(text);
        assertThat(diags).hasSize(1);
        assertThat(diags.get(0).getRange().getStart().getLine()).isEqualTo(4);
    }

    @Test
    void disableLine_specificCode() {
        String text = """
                rule "A"
                when
                then
                  insert(new Person()) // @drl-lsp-lint:disable-line missing-semicolon
                  update(new Person())
                end
                """;

        List<Diagnostic> diags = DRLLintHelper.lint(text);
        assertThat(diags).hasSize(1);
        assertThat(diags.get(0).getRange().getStart().getLine()).isEqualTo(4);
    }

    @Test
    void disableNextLine_wildcard() {
        String text = """
                rule "A"
                when
                then
                  // @drl-lsp-lint:disable-next-line
                  insert(new Person())
                  update(new Person())
                end
                """;

        List<Diagnostic> diags = DRLLintHelper.lint(text);
        assertThat(diags).hasSize(1);
        assertThat(diags.get(0).getRange().getStart().getLine()).isEqualTo(5);
    }

    @Test
    void disableNextLine_specificCode() {
        String text = """
                rule "A"
                when
                then
                  // @drl-lsp-lint:disable-next-line missing-semicolon
                  insert(new Person())
                end
                """;

        List<Diagnostic> diags = DRLLintHelper.lint(text);
        assertThat(diags).isEmpty();
    }

    @Test
    void disableNextLine_multiLineBlockComment_anchorsToLineAfterClosingComment() {
        String text = """
                rule "A"
                when
                then
                  /*
                   * Note on suppression
                   * @drl-lsp-lint:disable-next-line missing-semicolon
                   */
                  insert(new Person())
                  update(new Person())
                end
                """;

        List<Diagnostic> diags = DRLLintHelper.lint(text);
        // Line 7 (insert) is suppressed; line 8 (update) should be reported
        assertThat(diags).hasSize(1);
        assertThat(diags.get(0).getRange().getStart().getLine()).isEqualTo(8);
    }

    @Test
    void regionDisableAndEnable() {
        String text = """
                // @drl-lsp-lint:disable missing-semicolon
                rule "A"
                when
                then
                  insert(new Person())
                end
                // @drl-lsp-lint:enable missing-semicolon
                rule "B"
                when
                then
                  insert(new Person())
                end
                """;

        List<Diagnostic> diags = DRLLintHelper.lint(text);
        assertThat(diags).hasSize(1);
        assertThat(diags.get(0).getRange().getStart().getLine()).isEqualTo(10);
    }

    @Test
    void regionPartialEnablement_usingExclusionSet() {
        String text = """
                // @drl-lsp-lint:disable
                rule "A"
                when
                  Person(
                    name == "A"
                    age > 20
                  )
                then
                  insert(new Person())
                end
                // @drl-lsp-lint:enable missing-separator
                rule "B"
                when
                  Person(
                    name == "B"
                    age > 20
                  )
                then
                  insert(new Person())
                end
                """;

        List<Diagnostic> diags = DRLLintHelper.lint(text);
        // In Rule B: missing-separator is re-enabled, missing-semicolon remains suppressed
        assertThat(diags).hasSize(1);
        assertThat(diags.get(0).getCode().getLeft()).isEqualTo(DRLLintHelper.CODE_MISSING_SEPARATOR);
        assertThat(diags.get(0).getRange().getStart().getLine()).isEqualTo(14);
    }

    @Test
    void disableRule_precedingComment() {
        String text = """
                // @drl-lsp-lint:disable-rule missing-separator
                rule "A"
                when
                  Person(
                    name == "A"
                    age > 20
                  )
                then
                end
                rule "B"
                when
                  Person(
                    name == "B"
                    age > 30
                  )
                then
                end
                """;

        List<Diagnostic> diags = DRLLintHelper.lint(text);
        assertThat(diags).hasSize(1);
        assertThat(diags.get(0).getRange().getStart().getLine()).isEqualTo(12);
    }

    @Test
    void disableRule_insideRule() {
        String text = """
                rule "A"
                  // @drl-lsp-lint:disable-rule missing-semicolon
                when
                then
                  insert(new Person())
                end
                rule "B"
                when
                then
                  insert(new Person())
                end
                """;

        List<Diagnostic> diags = DRLLintHelper.lint(text);
        assertThat(diags).hasSize(1);
        assertThat(diags.get(0).getRange().getStart().getLine()).isEqualTo(9);
    }

    @Test
    void disableRule_unclosedRuleDoesNotSwallowNextRule() {
        String text = """
                // @drl-lsp-lint:disable-rule missing-end
                rule "Unclosed"
                when
                then
                rule "NextUnclosed"
                when
                then
                """;

        List<Diagnostic> diags = DRLLintHelper.lint(text);
        // Rule "Unclosed" had missing-end suppressed; Rule "NextUnclosed" should still be flagged
        assertThat(diags).hasSize(1);
        assertThat(diags.get(0).getCode().getLeft()).isEqualTo(DRLLintHelper.CODE_MISSING_END);
        assertThat(diags.get(0).getRange().getStart().getLine()).isEqualTo(4);
    }

    @Test
    void droolsType_unknownTypeSuppressed() {
        String text = """
                // @drl-lsp-lint:disable-file unknown-type
                rule "R"
                when
                  NonExistentType()
                then
                end
                """;

        List<Diagnostic> diags = DRLLintHelper.lintUnknownTypes(text, null, Map.of(),
                ClassIndex.empty(), ClassMemberIndex.empty(), true);
        assertThat(diags).isEmpty();
    }

    @Test
    void droolsType_unknownMemberSuppressed() {
        String text = """
                declare enum Color
                  RED, GREEN;
                end
                declare Widget
                  c : Color
                end
                rule "R"
                when
                  Widget( c == Color.REDD ) // @drl-lsp-lint:disable-line unknown-member
                  Widget( c == Color.BLUEE )
                then
                end
                """;

        DRLDiagnosticHelper.Parsed parsed = DRLDiagnosticHelper.parse(text);
        List<Diagnostic> diags = DRLLintHelper.lintUnknownTypes(
                text, parsed.compilationUnit, null, Map.of(),
                ClassIndex.empty(), ClassMemberIndex.empty(), false, parsed.suppression);
        assertThat(diags).singleElement().satisfies(d -> {
            assertThat(d.getCode().getLeft()).isEqualTo(DRLLintHelper.CODE_UNKNOWN_MEMBER);
            assertThat(d.getMessage()).contains("BLUEE");
            assertThat(d.getRange().getStart().getLine()).isEqualTo(9);
        });
    }

    @Test
    void droolsDeprecated_halfConstraintSuppressed() {
        String text = """
                rule "Deprecated"
                when
                  Person( age > 10 && < 20 ) // @drl-lsp-lint:disable-line half-constraint
                then
                end
                """;

        DRLDiagnosticHelper.Parsed parsed = DRLDiagnosticHelper.parse(text);
        // Suppressed deprecation should not be emitted, and syntax error should not resurface
        assertThat(parsed.diagnostics).isEmpty();
    }

    @Test
    void droolsDeprecated_patternConnectiveSuppressed() {
        String text = """
                // @drl-lsp-lint:disable-file pattern-connective
                rule "Deprecated"
                when
                  Person() && Address()
                then
                end
                """;

        DRLDiagnosticHelper.Parsed parsed = DRLDiagnosticHelper.parse(text);
        assertThat(parsed.diagnostics).isEmpty();
    }

    @Test
    void diagnosticCapPreservation_suppressedDiagnosticsDoNotConsumeCap() {
        // Build 25 lines of missing semicolon inside a suppressed block, followed by 1 unsuppressed line
        StringBuilder sb = new StringBuilder();
        sb.append("rule \"CapTest\"\nwhen\nthen\n");
        sb.append("// @drl-lsp-lint:disable missing-semicolon\n");
        for (int i = 0; i < 25; i++) {
            sb.append("  insert(new Person())\n");
        }
        sb.append("// @drl-lsp-lint:enable missing-semicolon\n");
        sb.append("  insert(new Person())\n");
        sb.append("end\n");

        List<Diagnostic> diags = DRLLintHelper.lint(sb.toString());
        // The 25 suppressed lines should not exhaust the 20-diagnostic limit;
        // the 1 unsuppressed line after the enable must be reported.
        assertThat(diags).hasSize(1);
        assertThat(diags.get(0).getCode().getLeft()).isEqualTo(DRLLintHelper.CODE_MISSING_SEMICOLON);
    }

    @Test
    void diagnosticCapPreservation_mvelSuppressedGettersDoNotHideLaterGetter() {
        System.setProperty("drools.lsp.lint.mvelPropertyAccess", "warning");
        StringBuilder sb = new StringBuilder();
        sb.append("rule \"MvelCapTest\"\nwhen\n");
        sb.append("// @drl-lsp-lint:disable mvel-property-access\n");
        for (int i = 0; i < 25; i++) {
            sb.append("  Person( getName() == \"John\" )\n");
        }
        sb.append("// @drl-lsp-lint:enable mvel-property-access\n");
        sb.append("  Person( getAge() > 20 )\n");
        sb.append("then\nend\n");

        String text = sb.toString();
        List<Diagnostic> diags = DRLLintHelper.lint(text);
        assertThat(diags).singleElement().satisfies(d -> {
            assertThat(d.getCode().getLeft()).isEqualTo(DRLLintHelper.CODE_MVEL_PROPERTY_ACCESS);
            assertThat(d.getMessage()).contains("age");
        });

        List<TextEdit> edits = DRLLintHelper.mvelPropertyAccessEdits(text);
        assertThat(edits).singleElement()
                .satisfies(e -> assertThat(e.getNewText()).isEqualTo("age"));
    }

    @Test
    void parserDiagnosticsAreNeverSuppressed() {
        String text = """
                // @drl-lsp-lint:disable-file
                rule "SyntaxError"
                when
                  Person( name == )
                then
                  insert(new Person())
                """;

        DRLDiagnosticHelper.Parsed parsed = DRLDiagnosticHelper.parse(text);
        // Parser/syntax diagnostics are never dropped by @drl-lsp-lint:disable-file
        assertThat(parsed.diagnostics).isNotEmpty()
                .allSatisfy(d -> assertThat(d.getSource()).isEqualTo("drools-drl-parser"));
        // Meanwhile all drools-lint diagnostics on the same file are suppressed
        assertThat(DRLLintHelper.lint(text, parsed.suppression)).isEmpty();
    }

    @Test
    void directiveInsideStringLiteralIsIgnored() {
        String text = """
                rule "A"
                when
                  String( this == "// @drl-lsp-lint:disable-file" )
                then
                  insert(new Person())
                end
                """;

        List<Diagnostic> diags = DRLLintHelper.lint(text);
        // The missing semicolon on the consequence should still be reported
        assertThat(diags).hasSize(1);
        assertThat(diags.get(0).getCode().getLeft()).isEqualTo(DRLLintHelper.CODE_MISSING_SEMICOLON);
    }

    @Test
    void unknownDirectiveActionEmitsWarning() {
        String text = """
                // @drl-lsp-lint:disable-lines missing-semicolon
                rule "A"
                when
                then
                  insert(new Person())
                end
                """;

        DRLLintSuppression.SuppressionIndex index = DRLDiagnosticHelper.parse(text).suppression;
        List<Diagnostic> warnings = index.getDirectiveDiagnostics();
        assertThat(warnings).hasSize(1);
        assertThat(warnings.get(0).getSeverity()).isEqualTo(DiagnosticSeverity.Warning);
        assertThat(warnings.get(0).getMessage()).contains("Unknown directive action '@drl-lsp-lint:disable-lines'");

        // Since action was invalid, missing-semicolon is NOT suppressed
        List<Diagnostic> diags = DRLLintHelper.lint(text, index);
        assertThat(diags).hasSize(1);
        assertThat(diags.get(0).getCode().getLeft()).isEqualTo(DRLLintHelper.CODE_MISSING_SEMICOLON);
    }

    @Test
    void unknownLinterCodeEmitsWarning() {
        String text = """
                // @drl-lsp-lint:disable-line non-existent-code, missing-semicolon
                rule "A"
                when
                then
                  insert(new Person()) // @drl-lsp-lint:disable-line typo-code
                end
                """;

        DRLLintSuppression.SuppressionIndex index = DRLDiagnosticHelper.parse(text).suppression;
        List<Diagnostic> warnings = index.getDirectiveDiagnostics();
        assertThat(warnings).hasSize(2);
        assertThat(warnings.get(0).getMessage()).contains("Unknown linter code 'non-existent-code'");
        assertThat(warnings.get(1).getMessage()).contains("Unknown linter code 'typo-code'");
    }

    @Test
    void mvelPropertyAccessQuickFixRespectsSuppression() {
        String text = """
                rule "Mvel"
                when
                  Person( getName() == "John" ) // @drl-lsp-lint:disable-line mvel-property-access
                  Person( getAge() > 20 )
                then
                end
                """;

        // 1-arg overload must honor suppression directives directly
        List<TextEdit> editsFromText = DRLLintHelper.mvelPropertyAccessEdits(text);
        assertThat(editsFromText).singleElement()
                .satisfies(e -> assertThat(e.getNewText()).isEqualTo("age"));

        // Explicit SuppressionIndex overload produces identical result
        DRLLintSuppression.SuppressionIndex suppression = DRLDiagnosticHelper.parse(text).suppression;
        List<TextEdit> editsWithIndex = DRLLintHelper.mvelPropertyAccessEdits(text, suppression);
        assertThat(editsWithIndex).singleElement()
                .satisfies(e -> assertThat(e.getNewText()).isEqualTo("age"));
    }
}
