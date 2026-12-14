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

package org.drools.lsp.server;

import java.nio.file.Files;
import java.nio.file.Path;
import java.util.List;
import java.util.Set;

import com.google.gson.JsonObject;
import com.google.gson.JsonParser;
import org.drools.completion.ClassIndex;
import org.drools.completion.DRLLintSuppression;
import org.drools.formatter.FormatterOptions;
import org.eclipse.lsp4j.CodeAction;
import org.eclipse.lsp4j.CodeActionContext;
import org.eclipse.lsp4j.CodeActionParams;
import org.eclipse.lsp4j.Command;
import org.eclipse.lsp4j.CompletionItem;
import org.eclipse.lsp4j.CompletionParams;
import org.eclipse.lsp4j.DefinitionParams;
import org.eclipse.lsp4j.DidChangeConfigurationParams;
import org.eclipse.lsp4j.DidChangeTextDocumentParams;
import org.eclipse.lsp4j.DidCloseTextDocumentParams;
import org.eclipse.lsp4j.TextDocumentContentChangeEvent;
import org.eclipse.lsp4j.VersionedTextDocumentIdentifier;
import org.eclipse.lsp4j.DocumentDiagnosticParams;
import org.eclipse.lsp4j.DocumentDiagnosticReport;
import org.eclipse.lsp4j.DocumentFormattingParams;
import org.eclipse.lsp4j.DocumentRangeFormattingParams;
import org.eclipse.lsp4j.FormattingOptions;
import org.eclipse.lsp4j.Hover;
import org.eclipse.lsp4j.HoverParams;
import org.eclipse.lsp4j.InitializeParams;
import org.eclipse.lsp4j.InlayHint;
import org.eclipse.lsp4j.InlayHintParams;
import org.eclipse.lsp4j.Location;
import org.eclipse.lsp4j.Diagnostic;
import org.eclipse.lsp4j.Position;
import org.eclipse.lsp4j.Range;
import org.eclipse.lsp4j.PrepareRenameParams;
import org.eclipse.lsp4j.ReferenceContext;
import org.eclipse.lsp4j.ReferenceParams;
import org.eclipse.lsp4j.RenameParams;
import org.eclipse.lsp4j.TextDocumentIdentifier;
import org.eclipse.lsp4j.TextEdit;
import org.eclipse.lsp4j.WorkspaceEdit;
import org.eclipse.lsp4j.TypeHierarchyItem;
import org.eclipse.lsp4j.TypeHierarchyPrepareParams;
import org.eclipse.lsp4j.TypeHierarchySubtypesParams;
import org.eclipse.lsp4j.TypeHierarchySupertypesParams;
import org.eclipse.lsp4j.jsonrpc.messages.Either;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.io.TempDir;

import static org.assertj.core.api.Assertions.assertThat;
import static org.drools.lsp.server.TestHelperMethods.getDroolsLspDocumentService;

class DroolsLspDocumentServiceTest {

    @Test
    void getCompletionItems() {
        DroolsLspDocumentService droolsLspDocumentService = getDroolsLspDocumentService("");

        CompletionParams completionParams = new CompletionParams();
        completionParams.setTextDocument(new TextDocumentIdentifier("myDocument"));
        Position caretPosition = new Position();
        caretPosition.setCharacter(0);
        caretPosition.setLine(0);
        completionParams.setPosition(caretPosition);

        List<CompletionItem> result = droolsLspDocumentService.getCompletionItems(completionParams);
        assertThat(result.stream().map(CompletionItem::getInsertText).anyMatch("package"::equals)).isTrue();
    }

    @Test
    void getCompletionItems_findLHSandRHS() {
        String drl =
                "package org.test;\n" +
                        "import org.test.model.Person;\n" +
                        "rule TestRule when\n" +
                        "  $p:Person() \n" +
                        "then\n" +
                        "  System.out.println($p.getName()); \n" +
                        "end";

        DroolsLspDocumentService droolsLspDocumentService = getDroolsLspDocumentService(drl);

        CompletionParams completionParams = new CompletionParams();
        completionParams.setTextDocument(new TextDocumentIdentifier("myDocument"));

        completionParams.setPosition(new Position(1, 0));
        List<CompletionItem> result = droolsLspDocumentService.getCompletionItems(completionParams);
        assertThat(hasItem(result, "import")).isTrue();
        assertThat(hasItem(result, "rule")).isTrue();

        completionParams.setPosition(new Position(3, 14));
        result = droolsLspDocumentService.getCompletionItems(completionParams);
        assertThat(hasItem(result, "then")).isTrue();  // LHS

        completionParams.setPosition(new Position(5, 36));
        result = droolsLspDocumentService.getCompletionItems(completionParams);
        assertThat(hasItem(result, "end")).isTrue(); // RHS
    }

    private boolean hasItem(List<CompletionItem> result, String text) {
        return result.stream().map(CompletionItem::getInsertText).anyMatch(text::equals);
    }

    @Test
    void definitionJumpsToDeclareBlock() throws Exception {
        String drl = """
                package demo;

                declare Person
                  name : String
                end

                rule R
                  when
                    Person( name == "x" )
                  then
                end
                """;
        DroolsLspDocumentService service = getDroolsLspDocumentService(drl);

        DefinitionParams params = new DefinitionParams(
                new TextDocumentIdentifier("myDocument"), new Position(8, 6));
        List<? extends Location> locations = service.definition(params).get().getLeft();

        assertThat(locations).hasSize(1);
        assertThat(locations.get(0).getUri()).isEqualTo("myDocument");
        assertThat(locations.get(0).getRange().getStart().getLine()).isEqualTo(2);
    }

    @Test
    void brokenDocumentProducesSyntaxDiagnostics() {
        String brokenDrl = "rule R when Person( then end";
        DroolsLspDocumentService service = getDroolsLspDocumentService(brokenDrl);

        List<Diagnostic> diags = service.validate("myDocument");
        assertThat(diags).isNotEmpty();
        assertThat(diags)
                 .anySatisfy(d -> assertThat(d.getSource()).isEqualTo("drools-drl-parser"));
    }

    @Test
    void pullDiagnosticReportsErrors() throws Exception {
        String brokenDrl = "rule R when Person( then end";
        DroolsLspDocumentService service = getDroolsLspDocumentService(brokenDrl);

        DocumentDiagnosticReport report = service.diagnostic(
                new DocumentDiagnosticParams(new TextDocumentIdentifier("myDocument"))).get();

        assertThat(report.getRelatedFullDocumentDiagnosticReport().getItems())
                .isNotEmpty()
                .anySatisfy(d -> assertThat(d.getSource()).isEqualTo("drools-drl-parser"));
    }

    @Test
    void structuralLintComplementsSyntaxDiagnostics() {
        // Missing 'end': the lint pass anchors a friendly warning at the rule
        // header, alongside whatever the parser reports near EOF.
        String drl = "rule \"A\"\n  when\n  then\n";
        DroolsLspDocumentService service = getDroolsLspDocumentService(drl);

        List<Diagnostic> diags = service.validate("myDocument");
        assertThat(diags)
                .anySatisfy(d -> assertThat(d.getSource()).isEqualTo("drools-lint"));
    }

    @Test
    void cleanDocumentProducesNoDiagnostics() {
        String drl = "package demo;\n"
                + "rule \"R\"\n"
                + "  when\n"
                + "  then\n"
                + "end\n";
        DroolsLspDocumentService service = getDroolsLspDocumentService(drl);

        assertThat(service.validate("myDocument")).isEmpty();
    }

    @Test
    void hoverShowsDeclaredTypeStructure() throws Exception {
        String drl = """
                package demo;

                declare Person
                  name : String
                end

                rule R
                  when
                    Person( name == "x" )
                  then
                end
                """;
        DroolsLspDocumentService service = getDroolsLspDocumentService(drl);

        HoverParams params = new HoverParams(
                new TextDocumentIdentifier("myDocument"), new Position(8, 6));
        Hover hover = service.hover(params).get();

        assertThat(hover).isNotNull();
        assertThat(hover.getContents().getRight().getValue())
                .contains("declare Person")
                .contains("name : String");
    }

    @Test
    void hoverShowsBoundVariableType() throws Exception {
        String drl = """
                package demo;

                declare Person
                  name : String
                end

                rule R
                  when
                    $p : Person( name == "x" )
                  then
                end
                """;
        DroolsLspDocumentService service = getDroolsLspDocumentService(drl);

        // Caret on "$p" at line 8, character 4.
        HoverParams params = new HoverParams(
                new TextDocumentIdentifier("myDocument"), new Position(8, 4));
        Hover hover = service.hover(params).get();

        assertThat(hover).isNotNull();
        assertThat(hover.getContents().getRight().getValue())
                .contains("declare Person")
                .contains("name : String");
    }

    @Test
    void hoverShowsJavaLangTypeWithoutExplicitImport() throws Exception {
        // java.lang.* is implicitly available in DRL — no import needed.
        String drl = """
                package demo;

                rule R
                  when
                    Object()
                  then
                end
                """;
        DroolsLspDocumentService service = getDroolsLspDocumentService(drl);

        // Caret on "Object" at line 4, character 4.
        HoverParams params = new HoverParams(
                new TextDocumentIdentifier("myDocument"), new Position(4, 4));
        Hover hover = service.hover(params).get();

        assertThat(hover).isNotNull();
        assertThat(hover.getContents().getRight().getValue())
                .contains("java.lang.Object");
    }

    @Test
    void inlayHintShowsBindingTypeAtRhsUsage() throws Exception {
        String drl = "rule \"r\" when\n"
                + "  $p : Patient(age > 18)\n"
                + "then\n"
                + "  update($p);\n"
                + "end\n";
        DroolsLspDocumentService service = getDroolsLspDocumentService(drl);

        InlayHintParams params = new InlayHintParams(
                new TextDocumentIdentifier("myDocument"),
                new Range(new Position(0, 0), new Position(99, 0)));
        List<InlayHint> hints = service.inlayHint(params).get();

        assertThat(hints).isNotEmpty();
        assertThat(hints).anySatisfy(h ->
                assertThat(h.getLabel().getLeft()).isEqualTo(": Patient"));
    }

    @Test
    void inlayHintReturnsEmptyWhenDisabledBySetting() throws Exception {
        String previous = System.getProperty("drools.lsp.inlayHints.enabled");
        System.setProperty("drools.lsp.inlayHints.enabled", "false");
        try {
            String drl = "rule \"r\" when\n"
                    + "  $p : Patient(age > 18)\n"
                    + "then\n"
                    + "  update($p);\n"
                    + "end\n";
            DroolsLspDocumentService service = getDroolsLspDocumentService(drl);

            InlayHintParams params = new InlayHintParams(
                    new TextDocumentIdentifier("myDocument"),
                    new Range(new Position(0, 0), new Position(99, 0)));

            assertThat(service.inlayHint(params).get()).isEmpty();
        } finally {
            if (previous == null) {
                System.clearProperty("drools.lsp.inlayHints.enabled");
            } else {
                System.setProperty("drools.lsp.inlayHints.enabled", previous);
            }
        }
    }

    private static final String TYPE_HIERARCHY_DRL = """
            package demo;

            declare Animal
              legs : int
            end

            declare Dog extends Animal
              good : boolean
            end
            """;

    @Test
    void prepareTypeHierarchyResolvesDeclare() throws Exception {
        DroolsLspDocumentService service = getDroolsLspDocumentService(TYPE_HIERARCHY_DRL);

        TypeHierarchyPrepareParams params = new TypeHierarchyPrepareParams();
        params.setTextDocument(new TextDocumentIdentifier("myDocument"));
        params.setPosition(new Position(6, 9)); // caret on "Dog"

        List<TypeHierarchyItem> items = service.prepareTypeHierarchy(params).get();

        assertThat(items).hasSize(1);
        assertThat(items.get(0).getName()).isEqualTo("Dog");
        assertThat(items.get(0).getUri()).isEqualTo("myDocument");
    }

    @Test
    void typeHierarchySupertypesResolvesDeclaredParent() throws Exception {
        DroolsLspDocumentService service = getDroolsLspDocumentService(TYPE_HIERARCHY_DRL);

        TypeHierarchyPrepareParams prepare = new TypeHierarchyPrepareParams();
        prepare.setTextDocument(new TextDocumentIdentifier("myDocument"));
        prepare.setPosition(new Position(6, 9)); // "Dog"
        TypeHierarchyItem dog = service.prepareTypeHierarchy(prepare).get().get(0);

        List<TypeHierarchyItem> supers =
                service.typeHierarchySupertypes(new TypeHierarchySupertypesParams(dog)).get();

        assertThat(supers).hasSize(1);
        assertThat(supers.get(0).getName()).isEqualTo("Animal");
    }

    @Test
    void renameRewritesDeclaredTypeUses() throws Exception {
        String drl = """
                package demo;

                declare Person
                  name : String
                end

                rule R
                  when
                    Person( name == "x" )
                  then
                    insert(new Person());
                end
                """;
        DroolsLspDocumentService service = getDroolsLspDocumentService(drl);

        RenameParams params = new RenameParams();
        params.setTextDocument(new TextDocumentIdentifier("myDocument"));
        params.setPosition(new Position(8, 5)); // caret on the pattern "Person"
        params.setNewName("Customer");

        WorkspaceEdit edit = service.rename(params).get();

        assertThat(edit).isNotNull();
        List<TextEdit> edits = edit.getChanges().get("myDocument");
        assertThat(edits).hasSize(3); // declare, pattern, RHS new
        assertThat(edits).allSatisfy(e -> assertThat(e.getNewText()).isEqualTo("Customer"));
    }

    @Test
    void prepareRenameRejectsClasspathType() throws Exception {
        String drl = """
                package demo;
                import org.example.Pet;
                rule R
                  when
                    Pet( )
                  then
                end
                """;
        DroolsLspDocumentService service = getDroolsLspDocumentService(drl);

        PrepareRenameParams params = new PrepareRenameParams();
        params.setTextDocument(new TextDocumentIdentifier("myDocument"));
        params.setPosition(new Position(4, 5)); // caret on "Pet"

        // null → the client refuses the rename.
        assertThat(service.prepareRename(params).get()).isNull();
    }

    @Test
    void referencesFindsDeclaredTypeUses() throws Exception {
        String drl = """
                package demo;

                declare Person
                  name : String
                end

                rule R
                  when
                    Person( name == "x" )
                  then
                    insert(new Person());
                end
                """;
        DroolsLspDocumentService service = getDroolsLspDocumentService(drl);

        ReferenceParams params = new ReferenceParams();
        params.setTextDocument(new TextDocumentIdentifier("myDocument"));
        params.setPosition(new Position(8, 5)); // caret on the pattern "Person"
        params.setContext(new ReferenceContext(true));

        List<? extends Location> refs = service.references(params).get();

        // declare(2), pattern(8), RHS new(10)
        assertThat(refs).hasSize(3);
        assertThat(refs).allSatisfy(l -> assertThat(l.getUri()).isEqualTo("myDocument"));
    }

    @Test
    void typeHierarchySubtypesResolvesDeclaredChild() throws Exception {
        DroolsLspDocumentService service = getDroolsLspDocumentService(TYPE_HIERARCHY_DRL);

        TypeHierarchyPrepareParams prepare = new TypeHierarchyPrepareParams();
        prepare.setTextDocument(new TextDocumentIdentifier("myDocument"));
        prepare.setPosition(new Position(2, 9)); // "Animal"
        TypeHierarchyItem animal = service.prepareTypeHierarchy(prepare).get().get(0);

        List<TypeHierarchyItem> subs =
                service.typeHierarchySubtypes(new TypeHierarchySubtypesParams(animal)).get();

        assertThat(subs).hasSize(1);
        assertThat(subs.get(0).getName()).isEqualTo("Dog");
    }

    // ── unknown-type lint ────────────────────────────────────────────────

    private static final String TYPO_DRL = """
            package demo;

            declare Person
              name : String
            end

            rule R
              when
                Persn( )
              then
            end
            """;

    @Test
    void unknownTypeLintSuppressedUntilClasspathResolved() {
        // Default service: classpath unresolved (empty index) → pass is skipped,
        // so a misspelled type produces no drools-type diagnostic.
        DroolsLspDocumentService service = getDroolsLspDocumentService(TYPO_DRL);

        assertThat(service.validate("myDocument"))
                .noneSatisfy(d -> assertThat(d.getSource()).isEqualTo("drools-type"));
    }

    /**
     * A source-only workspace before Maven has run: the class index carries
     * Java-source-derived names, so it is not empty, but nothing is known about
     * the dependencies. Judging a type unknown on that basis reports every
     * dependency type as a typo, so the pass waits.
     */
    @Test
    void unknownTypeLintWaitsForTheDependencyClasspath(@TempDir Path dir) throws Exception {
        Path classFile = dir.resolve("com/example/Marker.class");
        Files.createDirectories(classFile.getParent());
        Files.createFile(classFile);

        DroolsLspServer server = TestHelperMethods.getDroolsLspServerForDocument(TYPO_DRL);
        DroolsLspDocumentService service = server.getTextDocumentService();
        service.setClassIndex(ClassIndex.build(Set.of(dir)));

        assertThat(service.validate("myDocument"))
                .noneSatisfy(d -> assertThat(d.getSource()).isEqualTo("drools-type"));
    }

    @Test
    void unknownTypeLintReportsTypoOnceClasspathResolved(@TempDir Path dir) throws Exception {
        Path classFile = dir.resolve("com/example/Marker.class");
        Files.createDirectories(classFile.getParent());
        Files.createFile(classFile);

        // Readiness is the dependency classpath having resolved, which is what
        // the lint waits for — a populated class index no longer implies it,
        // since source-derived names reach that index before Maven runs.
        DroolsLspServer server = TestHelperMethods.getDroolsLspServerForDocument(TYPO_DRL);
        DroolsLspDocumentService service = server.getTextDocumentService();
        service.setClassIndex(ClassIndex.build(Set.of(dir)));
        server.setClasspathEntriesForTest(Set.of(dir));

        List<Diagnostic> diags = service.validate("myDocument");
        assertThat(diags).anySatisfy(d -> {
            assertThat(d.getSource()).isEqualTo("drools-type");
            assertThat(d.getMessage()).contains("Persn").contains("Did you mean 'Person'");
        });
    }

    @Test
    void buildUnknownTypeActionsOffersReplaceFix() {
        Diagnostic d = new Diagnostic();
        d.setSource("drools-type");
        d.setData("Person");
        d.setRange(new Range(new Position(8, 4), new Position(8, 9)));

        List<Either<Command, CodeAction>> actions =
                DroolsLspDocumentService.buildUnknownTypeActions("myDocument", List.of(d));

        assertThat(actions).hasSize(1);
        CodeAction ca = actions.get(0).getRight();
        assertThat(ca.getTitle()).isEqualTo("Replace with 'Person'");
        assertThat(ca.getEdit().getChanges().get("myDocument"))
                .singleElement()
                .satisfies(e -> assertThat(e.getNewText()).isEqualTo("Person"));
    }

    private static final String MESSY = "package p;\nrule R\n  when\n    $p:Person(age>18)\n  then\nend\n";

    private static DocumentFormattingParams formattingParams(int tabSize, boolean insertSpaces) {
        DocumentFormattingParams params = new DocumentFormattingParams();
        params.setTextDocument(new TextDocumentIdentifier("myDocument"));
        params.setOptions(new FormattingOptions(tabSize, insertSpaces));
        return params;
    }

    @Test
    void formattingReplacesTheWholeDocumentWithTheFormattedText() throws Exception {
        DroolsLspDocumentService service = getDroolsLspDocumentService(MESSY);

        List<? extends TextEdit> edits = service.formatting(formattingParams(2, true)).get();

        assertThat(edits).hasSize(1);
        assertThat(edits.get(0).getRange().getStart()).isEqualTo(new Position(0, 0));
        assertThat(edits.get(0).getNewText()).contains("    $p: Person( age > 18 )");
        assertThat(edits.get(0).getNewText()).endsWith("\n");
    }

    /** The editor's tabSize/insertSpaces win over the configured indent. */
    @Test
    void formattingHonoursTheRequestsIndentOptions() throws Exception {
        DroolsLspDocumentService service = getDroolsLspDocumentService(MESSY);

        String text = service.formatting(formattingParams(4, false)).get().get(0).getNewText();

        assertThat(text).contains("\n\twhen\n\t\t$p:");
    }

    @Test
    void formattingRefusesUnparseableInputWithNoEdits() throws Exception {
        DroolsLspDocumentService service = getDroolsLspDocumentService("rule R when Person( then end");

        assertThat(service.formatting(formattingParams(2, true)).get()).isEmpty();
    }

    @Test
    void rangeFormattingEditsOnlyTheTouchedStatements() throws Exception {
        String two = MESSY + "\nrule S\n  when\n    Order(  )\n  then\nend\n";
        DroolsLspDocumentService service = getDroolsLspDocumentService(two);

        DocumentRangeFormattingParams params = new DocumentRangeFormattingParams();
        params.setTextDocument(new TextDocumentIdentifier("myDocument"));
        params.setOptions(new FormattingOptions(2, true));
        params.setRange(new Range(new Position(7, 0), new Position(7, 0))); // inside rule S only

        List<? extends TextEdit> edits = service.rangeFormatting(params).get();

        assertThat(edits).hasSize(1);
        assertThat(edits.get(0).getRange().getStart().getLine()).isEqualTo(7);
        assertThat(edits.get(0).getNewText()).contains("Order()").doesNotContain("Person");
    }

    /** The comment sits inside the replaced range, so Format Selection must carry it. */
    @Test
    void rangeFormattingKeepsACommentTrailingTheRulesEnd() throws Exception {
        String two = "package p;\nrule R\n  when\n    $p:Person(age>18)\n  then\nend // done\n"
                + "rule S\n  when\n    Order(  )\n  then\nend\n";
        DroolsLspDocumentService service = getDroolsLspDocumentService(two);

        DocumentRangeFormattingParams params = new DocumentRangeFormattingParams();
        params.setTextDocument(new TextDocumentIdentifier("myDocument"));
        params.setOptions(new FormattingOptions(2, true));
        params.setRange(new Range(new Position(3, 0), new Position(3, 0)));

        List<? extends TextEdit> edits = service.rangeFormatting(params).get();

        assertThat(edits).hasSize(1);
        assertThat(edits.get(0).getNewText()).contains("// done").doesNotContain("rule S");
    }

    /**
     * LSP 3.17, Range: "the end position is exclusive. If you want to specify a
     * range that contains a line including the line ending character(s) then use
     * an end position denoting the start of the next line." A whole-line
     * selection therefore ends on a line it does not include.
     */
    @Test
    void rangeFormattingTreatsAnEndAtColumnZeroAsExclusive() throws Exception {
        String two = "package p;\nrule R\n  when\n    $p:Person(age>18)\n  then\nend\n"
                + "rule S\n  when\n    Order(  )\n  then\nend\n";
        DroolsLspDocumentService service = getDroolsLspDocumentService(two);

        DocumentRangeFormattingParams params = new DocumentRangeFormattingParams();
        params.setTextDocument(new TextDocumentIdentifier("myDocument"));
        params.setOptions(new FormattingOptions(2, true));
        params.setRange(new Range(new Position(1, 0), new Position(6, 0)));

        List<? extends TextEdit> edits = service.rangeFormatting(params).get();

        assertThat(edits).hasSize(1);
        assertThat(edits.get(0).getNewText()).contains("Person").doesNotContain("rule S");
        assertThat(edits.get(0).getRange().getEnd().getLine()).isEqualTo(6);
    }

    @Test
    void configuredOptionsApplyAndChangeLive() throws Exception {
        DroolsLspServer server = TestHelperMethods.getDroolsLspServerForDocument(MESSY);
        DroolsLspDocumentService service = server.getTextDocumentService();
        JsonObject settings = JsonParser.parseString(
                "{\"drools\":{\"lsp\":{\"formatter\":{\"parenPadding\":false}}}}").getAsJsonObject();

        server.getWorkspaceService().didChangeConfiguration(new DidChangeConfigurationParams(settings));

        assertThat(service.formatterOptions().parenPadding()).isFalse();
        assertThat(service.formatting(formattingParams(2, true)).get().get(0).getNewText())
                .contains("Person(age > 18)");

        // an unrelated settings push leaves the options alone
        server.getWorkspaceService().didChangeConfiguration(
                new DidChangeConfigurationParams(JsonParser.parseString("{\"editor\":{}}").getAsJsonObject()));
        assertThat(service.formatterOptions().parenPadding()).isFalse();
    }

    @Test
    void initializationOptionsSeedTheFormatterOptions() {
        JsonObject init = JsonParser.parseString(
                "{\"formatter\":{\"lineLength\":80},\"grouping\":{}}").getAsJsonObject();

        assertThat(DroolsLspServer.formatterOptionsOf(init).lineLength()).isEqualTo(80);
        assertThat(DroolsLspServer.formatterOptionsOf(null)).isEqualTo(FormatterOptions.DEFAULTS);
        assertThat(DroolsLspServer.formatterOptionsOf(JsonParser.parseString("{\"grouping\":{}}")))
                .isEqualTo(FormatterOptions.DEFAULTS);
    }

    /** A single-file client sends no rootUri; its options must still be applied. */
    @Test
    void initializationOptionsSeedEvenWithoutAWorkspaceRoot() throws Exception {
        DroolsLspServer server = TestHelperMethods.getDroolsLspServerForDocument(MESSY);
        InitializeParams params = new InitializeParams();
        params.setInitializationOptions(JsonParser.parseString("{\"formatter\":{\"lineLength\":80}}").getAsJsonObject());

        server.initialize(params).get();

        assertThat(server.getTextDocumentService().formatterOptions().lineLength()).isEqualTo(80);
    }

    // ── deprecated constructs ────────────────────────────────────────────

    @Test
    void deprecatedConstructsReachTheDocumentDiagnostics() {
        DroolsLspDocumentService service = getDroolsLspDocumentService(
                "package p;\nrule R when Person( age > 18 && < 65 ) then end\n");

        assertThat(service.validate("myDocument"))
                .isNotEmpty()
                .allSatisfy(d -> assertThat(d.getSource()).isEqualTo("drools-deprecated"));
    }

    @Test
    void buildDeprecatedConstructActionsOffersTheMigrationEdit() {
        Diagnostic d = new Diagnostic();
        d.setSource("drools-deprecated");
        d.setData("&& person.name");
        d.setRange(new Range(new Position(4, 30), new Position(4, 32)));

        List<Either<Command, CodeAction>> actions =
                DroolsLspDocumentService.buildDeprecatedConstructActions("myDocument", List.of(d));

        assertThat(actions).hasSize(1);
        CodeAction ca = actions.get(0).getRight();
        assertThat(ca.getTitle()).isEqualTo("Replace with '&& person.name'");
        assertThat(ca.getEdit().getChanges().get("myDocument"))
                .singleElement()
                .satisfies(e -> assertThat(e.getNewText()).isEqualTo("&& person.name"));
    }

    /** Constructs with no mechanical migration carry no data, so offer no fix. */
    @Test
    void buildDeprecatedConstructActionsSkipsDiagnosticsWithoutAReplacement() {
        Diagnostic d = new Diagnostic();
        d.setSource("drools-deprecated");
        d.setRange(new Range(new Position(2, 4), new Position(2, 5)));

        assertThat(DroolsLspDocumentService.buildDeprecatedConstructActions("myDocument", List.of(d)))
                .isEmpty();
    }

    @Test
    void validateCachesSuppressionIndexAndCodeActionReusesIt() throws Exception {
        String prop = "drools.lsp.lint.mvelPropertyAccess";
        String prev = System.getProperty(prop);
        try {
            System.setProperty(prop, "warning");
            String text = """
                    package p;
                    rule R
                      when
                        Person( getName() == "John" ) // @drl-lsp-lint:disable-line mvel-property-access
                        Person( getAge() > 20 )
                        Person( getScore() > 10 )
                      then
                    end
                    """;
            DroolsLspDocumentService service = getDroolsLspDocumentService(text);

            // validate() parses once and caches the SuppressionIndex for codeAction()
            service.validate("myDocument");
            DRLLintSuppression.SuppressionIndex cached = service.getCachedSuppressionForTest("myDocument");
            assertThat(cached).isNotNull();

            // Cursor on suppressed getName() line (line 3): no per-line fix; "convert all" only edits age & score
            CodeActionParams paramsOnSuppressed = new CodeActionParams(
                    new TextDocumentIdentifier("myDocument"),
                    new Range(new Position(3, 12), new Position(3, 21)),
                    new CodeActionContext(List.of()));
            List<Either<Command, CodeAction>> actions = service.codeAction(paramsOnSuppressed).get();
            assertThat(actions).singleElement().satisfies(either -> {
                CodeAction all = either.getRight();
                assertThat(all.getTitle()).contains("Convert all");
                assertThat(all.getEdit().getChanges().get("myDocument"))
                        .extracting(TextEdit::getNewText)
                        .containsExactly("age", "score");
            });
            // Cache entry remains the exact instance populated by validate()
            assertThat(service.getCachedSuppressionForTest("myDocument")).isSameAs(cached);

            // Editing the document invalidates the stale cached index; closing removes it
            DidChangeTextDocumentParams change = new DidChangeTextDocumentParams();
            change.setTextDocument(new VersionedTextDocumentIdentifier("myDocument", 2));
            change.setContentChanges(List.of(new TextDocumentContentChangeEvent(
                    "package p;\nrule R when Person( getAge() > 20 ) then end\n")));
            service.didChange(change);
            assertThat(service.getCachedSuppressionForTest("myDocument")).isNull();

            service.didClose(new DidCloseTextDocumentParams(new TextDocumentIdentifier("myDocument")));
            assertThat(service.getCachedSuppressionForTest("myDocument")).isNull();
        } finally {
            if (prev == null) {
                System.clearProperty(prop);
            } else {
                System.setProperty(prop, prev);
            }
        }
    }
}