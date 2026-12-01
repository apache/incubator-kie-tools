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

import java.net.URI;
import java.nio.file.Files;
import java.nio.file.Path;
import java.nio.file.Paths;
import java.util.ArrayList;
import java.util.Collections;
import java.util.HashMap;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Locale;
import java.util.Map;
import java.util.concurrent.CompletableFuture;
import java.util.concurrent.ConcurrentHashMap;
import java.util.function.Supplier;
import java.util.logging.Level;
import java.util.logging.Logger;

import org.drools.completion.ClassIndex;
import org.drools.completion.ClassMemberIndex;
import org.drools.completion.ClasspathTypeMembers;
import org.drools.completion.Field;
import org.drools.completion.DRLCompletionHelper;
import org.drools.completion.DRLCodeLensHelper;
import org.drools.completion.DRLDefinitionHelper;
import org.drools.completion.DRLReferencesHelper;
import org.drools.completion.DRLRenameHelper;
import org.drools.completion.DRLDiagnosticHelper;
import org.drools.completion.DRLDocumentSymbolHelper;
import org.drools.completion.DRLFoldingRangeHelper;
import org.drools.completion.DRLHoverHelper;
import org.drools.completion.DRLInlayHintHelper;
import org.drools.completion.DRLLintHelper;
import org.drools.completion.DRLLintSuppression;
import org.drools.completion.DRLTypeHierarchyHelper;
import org.drools.completion.JavaSourceTypeIndex;
import org.drools.formatter.DRLFormatter;
import org.drools.formatter.FormatterOptions;
import org.eclipse.lsp4j.CodeAction;
import org.eclipse.lsp4j.CodeActionKind;
import org.eclipse.lsp4j.CodeActionParams;
import org.eclipse.lsp4j.CodeLens;
import org.eclipse.lsp4j.CodeLensParams;
import org.eclipse.lsp4j.Command;
import org.eclipse.lsp4j.CompletionItem;
import org.eclipse.lsp4j.CompletionItemKind;
import org.eclipse.lsp4j.CompletionList;
import org.eclipse.lsp4j.CompletionParams;
import org.eclipse.lsp4j.DefinitionParams;
import org.eclipse.lsp4j.Diagnostic;
import org.eclipse.lsp4j.Location;
import org.eclipse.lsp4j.LocationLink;
import org.eclipse.lsp4j.DidChangeTextDocumentParams;
import org.eclipse.lsp4j.DidCloseTextDocumentParams;
import org.eclipse.lsp4j.DidOpenTextDocumentParams;
import org.eclipse.lsp4j.DidSaveTextDocumentParams;
import org.eclipse.lsp4j.DocumentDiagnosticParams;
import org.eclipse.lsp4j.DocumentDiagnosticReport;
import org.eclipse.lsp4j.DocumentFormattingParams;
import org.eclipse.lsp4j.DocumentRangeFormattingParams;
import org.eclipse.lsp4j.DocumentSymbol;
import org.eclipse.lsp4j.DocumentSymbolParams;
import org.eclipse.lsp4j.FoldingRange;
import org.eclipse.lsp4j.FoldingRangeRequestParams;
import org.eclipse.lsp4j.FormattingOptions;
import org.eclipse.lsp4j.Hover;
import org.eclipse.lsp4j.HoverParams;
import org.eclipse.lsp4j.InlayHint;
import org.eclipse.lsp4j.InlayHintParams;
import org.eclipse.lsp4j.SymbolInformation;
import org.eclipse.lsp4j.MessageParams;
import org.eclipse.lsp4j.MessageType;
import org.eclipse.lsp4j.Position;
import org.eclipse.lsp4j.PrepareRenameDefaultBehavior;
import org.eclipse.lsp4j.PrepareRenameParams;
import org.eclipse.lsp4j.PrepareRenameResult;
import org.eclipse.lsp4j.ReferenceParams;
import org.eclipse.lsp4j.RenameParams;
import org.eclipse.lsp4j.RelatedFullDocumentDiagnosticReport;
import org.eclipse.lsp4j.Range;
import org.eclipse.lsp4j.TextEdit;
import org.eclipse.lsp4j.TypeHierarchyItem;
import org.eclipse.lsp4j.TypeHierarchyPrepareParams;
import org.eclipse.lsp4j.TypeHierarchySubtypesParams;
import org.eclipse.lsp4j.TypeHierarchySupertypesParams;
import org.eclipse.lsp4j.WorkspaceEdit;
import org.eclipse.lsp4j.jsonrpc.messages.Either;
import org.eclipse.lsp4j.jsonrpc.messages.Either3;
import org.eclipse.lsp4j.services.TextDocumentService;

public class DroolsLspDocumentService implements TextDocumentService {

    private static final Logger logger = Logger.getLogger(DroolsLspDocumentService.class.getName());

    private record CachedSuppression(String text, DRLLintSuppression.SuppressionIndex index) {
    }

    private final Map<String, String> sourcesMap = new ConcurrentHashMap<>();
    private final Map<Path, String> openTextByPath = new ConcurrentHashMap<>();
    private final Map<String, CachedSuppression> suppressionCache = new ConcurrentHashMap<>();
    private volatile ClassIndex classIndex = ClassIndex.empty();
    private volatile ClassMemberIndex classMemberIndex = ClassMemberIndex.empty();
    private volatile JavaSourceTypeIndex javaSourceIndex = JavaSourceTypeIndex.empty();
    private volatile FormatterOptions formatterOptions = FormatterOptions.DEFAULTS;
    private final CompileDiagnostics compileDiagnostics;

    private final DroolsLspServer server;

    public DroolsLspDocumentService(DroolsLspServer server) {
        this.server = server;
        this.compileDiagnostics = new CompileDiagnostics(server, this::openTextAt);
        // Lets binding resolution describe types the DRL does not declare, so
        // hover and inlay hints work on Java fact classes. The closure reads the
        // live indexes on every call, so a rebuilt classpath needs no re-install.
        ClasspathTypeMembers.install(this::membersOfTypeName);
    }

    /**
     * Members of the type named {@code typeName} as written in the DRL, with
     * inherited members folded in — {@link ClassMemberIndex} reflects over the
     * full hierarchy, and its source fallback walks the {@code extends} chain,
     * so a superclass field resolves before and after a build. Empty when the
     * name is unknown or ambiguous.
     */
    private List<Field> membersOfTypeName(String typeName) {
        if (typeName == null || typeName.isEmpty()) {
            return Collections.emptyList();
        }
        String fqcn = typeName.indexOf('.') >= 0
                ? typeName
                : uniqueFqcnForSimpleName(typeName);
        return fqcn == null ? Collections.emptyList() : classMemberIndex.membersOf(fqcn);
    }

    /**
     * The single classpath FQCN whose simple name is {@code simpleName}, or
     * {@code null} when none or several match.
     *
     * <p>Weaker than {@code DRLCompletionHelper.resolveFqcn}, which consults the
     * document's imports first and so picks the right one of two same-named
     * classes. The seam carries no import context, so an explicitly imported type
     * whose simple name collides elsewhere on the classpath resolves to nothing
     * here, and a {@code declare ... extends} on it loses its inherited members.
     */
    private String uniqueFqcnForSimpleName(String simpleName) {
        String found = null;
        for (String fqcn : classIndex.forSimpleName(simpleName)) {
            if (found != null && !found.equals(fqcn)) {
                return null;
            }
            found = fqcn;
        }
        return found;
    }

    public void setClassIndex(ClassIndex classIndex) {
        this.classIndex = classIndex;
    }

    public void setClassMemberIndex(ClassMemberIndex classMemberIndex) {
        this.classMemberIndex = classMemberIndex;
    }

    public void setJavaSourceIndex(JavaSourceTypeIndex javaSourceIndex) {
        this.javaSourceIndex = javaSourceIndex;
    }

    public void setFormatterOptions(FormatterOptions options) {
        this.formatterOptions = options == null ? FormatterOptions.DEFAULTS : options;
    }

    FormatterOptions formatterOptions() {
        return formatterOptions;
    }

    CompileDiagnostics compileDiagnostics() {
        return compileDiagnostics;
    }

    /** The open buffer for {@code path}, whatever URI spelling the client used for it. */
    private String openTextAt(Path path) {
        return openTextByPath.get(path);
    }

    private void putSource(String uri, String text) {
        sourcesMap.put(uri, text);
        suppressionCache.computeIfPresent(uri, (k, cached) -> text.equals(cached.text()) ? cached : null);
        Path path = toPath(uri);
        if (path != null) {
            openTextByPath.put(path.toAbsolutePath().normalize(), text);
        }
    }

    private void removeSource(String uri) {
        sourcesMap.remove(uri);
        suppressionCache.remove(uri);
        Path path = toPath(uri);
        if (path != null) {
            openTextByPath.remove(path.toAbsolutePath().normalize());
        }
    }

    DRLLintSuppression.SuppressionIndex getCachedSuppressionForTest(String uri) {
        CachedSuppression cached = suppressionCache.get(uri);
        return cached == null ? null : cached.index();
    }

    ClassIndex getClassIndexForTest() {
        return classIndex;
    }

    ClassMemberIndex getClassMemberIndexForTest() {
        return classMemberIndex;
    }

    @Override
    public void didOpen(DidOpenTextDocumentParams params) {
        putSource(params.getTextDocument().getUri(), params.getTextDocument().getText());
    }

    /**
     * Runs syntax validation and the structural lint passes over the
     * current text of {@code uri} and returns the combined diagnostics
     * (empty when the document is unknown or clean).
     */
    List<Diagnostic> validate(String uri) {
        String text = sourcesMap.get(uri);
        // Parse once and share the tree between the syntax pass and the
        // unknown-type lint; the structural lint passes are parser-free.
        DRLDiagnosticHelper.Parsed parsed = DRLDiagnosticHelper.parse(text);
        if (text != null && parsed.suppression != null) {
            suppressionCache.put(uri, new CachedSuppression(text, parsed.suppression));
        }
        List<Diagnostic> diagnostics = new ArrayList<>(parsed.diagnostics);
        try {
            diagnostics.addAll(DRLLintHelper.lint(text, parsed.suppression));
        } catch (Exception e) {
            logger.log(Level.WARNING, "Lint pass failed for " + uri, e);
        }
        try {
            diagnostics.addAll(unknownTypeDiagnostics(uri, text, parsed));
        } catch (Exception e) {
            logger.log(Level.WARNING, "Unknown-type lint failed for " + uri, e);
        }
        if (parsed.suppression != null) {
            diagnostics.addAll(parsed.suppression.getDirectiveDiagnostics());
        }
        return diagnostics;
    }

    /**
     * Unknown-type warnings for {@code text}. Declared types and declared-enum
     * members are checked from the DRL alone; checks that need the classpath
     * (is a non-declared name a real type?) only flag once it has resolved
     * ({@code classIndex} non-empty), so an unresolved workspace doesn't make
     * every classpath/{@code java.lang} reference look unknown.
     */
    private List<Diagnostic> unknownTypeDiagnostics(String uri, String text,
                                                    DRLDiagnosticHelper.Parsed parsed) {
        if (text == null || text.isEmpty()) {
            return Collections.emptyList();
        }
        Path documentPath = toPath(uri);
        // Gated on the dependency classpath, not on the class index being
        // non-empty: source-derived names land in that index before Maven has
        // resolved anything, and judging a dependency type unknown on that basis
        // reports every one of them as a typo until the build catches up.
        return DRLLintHelper.lintUnknownTypes(text, parsed.compilationUnit, documentPath,
                openSiblings(documentPath), classIndex, classMemberIndex,
                server.isDependencyClasspathResolved(), parsed.suppression);
    }

    @Override
    public void didChange(DidChangeTextDocumentParams params) {
        String uri = params.getTextDocument().getUri();
        putSource(uri, params.getContentChanges().get(0).getText());
        compileDiagnostics.invalidate(toPath(uri));
    }

    @Override
    public CompletableFuture<Either<List<CompletionItem>, CompletionList>> completion(CompletionParams completionParams) {
        return CompletableFuture.supplyAsync(() -> {
            List<CompletionItem> items = attempt(() -> getCompletionItems(completionParams));
            if (items == null) {
                items = List.of();
            }
            boolean isIncomplete = items.stream().anyMatch(item -> item.getKind() == CompletionItemKind.Class);
            return Either.forRight(new CompletionList(isIncomplete, items));
        });
    }

    private <T> T attempt(Supplier<T> supplier) {
        try {
            return supplier.get();
        } catch (Exception e) {
            logger.log(Level.WARNING, "Error during completion/definition/code action", e);
            server.getClient().showMessage(new MessageParams(MessageType.Error, e.toString()));
        }
        return null;
    }

    public List<CompletionItem> getCompletionItems(CompletionParams completionParams) {
        String uri = completionParams.getTextDocument().getUri();
        String text = sourcesMap.get(uri);

        Position caretPosition = completionParams.getPosition();
        Path documentPath = toPath(uri);
        List<CompletionItem> completionItems = DRLCompletionHelper.getCompletionItems(text, caretPosition, server.getClient(), classIndex, classMemberIndex, documentPath, openSiblings(documentPath));

        logger.fine("Position=" + caretPosition);
        logger.fine("completionItems = " + completionItems);

        return completionItems;
    }

    /** Converts a document URI to a filesystem path, or null for non-file URIs. */
    private static Path toPath(String uri) {
        try {
            return Paths.get(URI.create(uri));
        } catch (Exception e) {
            return null;
        }
    }

    /** Current text for {@code uri}: the open buffer if present, else read from disk, else null. */
    private String textForUri(String uri) {
        String open = sourcesMap.get(uri);
        if (open != null) {
            return open;
        }
        Path p = toPath(uri);
        if (p == null) {
            return null;
        }
        try {
            return Files.readString(p);
        } catch (Exception e) {
            return null;
        }
    }

    /**
     * Open, possibly unsaved, sibling {@code .drl} buffers (same directory as
     * {@code documentPath}, excluding the document itself), keyed by normalized
     * absolute path. Lets cross-file resolution reflect edits not yet saved to
     * disk. Returns an empty map for non-file documents.
     */
    private Map<Path, String> openSiblings(Path documentPath) {
        Map<Path, String> open = new HashMap<>();
        if (documentPath == null) {
            return open;
        }
        Path docNorm = documentPath.toAbsolutePath().normalize();
        Path dir = docNorm.getParent();
        if (dir == null) {
            return open;
        }
        for (Map.Entry<String, String> e : sourcesMap.entrySet()) {
            Path p = toPath(e.getKey());
            if (p == null) {
                continue;
            }
            Path np = p.toAbsolutePath().normalize();
            if (np.equals(docNorm) || !np.toString().endsWith(".drl")) {
                continue;
            }
            if (dir.equals(np.getParent())) {
                open.put(np, e.getValue());
            }
        }
        return open;
    }

    @Override
    public CompletableFuture<Hover> hover(HoverParams params) {
        return CompletableFuture.supplyAsync(() -> {
            String uri = params.getTextDocument().getUri();
            String text = sourcesMap.get(uri);
            Path documentPath = toPath(uri);
            return attempt(() -> DRLHoverHelper.hover(
                    text, params.getPosition(), classIndex, classMemberIndex, documentPath,
                    openSiblings(documentPath)));
        });
    }

    @Override
    public CompletableFuture<List<InlayHint>> inlayHint(InlayHintParams params) {
        return CompletableFuture.supplyAsync(() -> {
            if (!inlayHintsEnabled() || params == null || params.getTextDocument() == null) {
                return Collections.<InlayHint>emptyList();
            }
            String uri = params.getTextDocument().getUri();
            String text = sourcesMap.get(uri);
            if (text == null) {
                return Collections.<InlayHint>emptyList();
            }
            Path documentPath = toPath(uri);
            // getHints is best-effort and never throws (returns [] on failure).
            return DRLInlayHintHelper.getHints(
                    text, params.getRange(), documentPath, openSiblings(documentPath));
        });
    }

    /**
     * Whether DRL inlay hints are produced, from the
     * {@code drools.lsp.inlayHints.enabled} system property (set via
     * {@code -Ddrools.lsp.inlayHints.enabled} by the extension). Defaults to
     * enabled; only an explicit {@code false} turns it off. VSCode's global
     * {@code editor.inlayHints.enabled} gates display independently.
     */
    private static boolean inlayHintsEnabled() {
        return !"false".equalsIgnoreCase(
                System.getProperty("drools.lsp.inlayHints.enabled", "true").trim());
    }

    @Override
    @SuppressWarnings("deprecation")  // Either<SymbolInformation, …> is the lsp4j signature; we return the DocumentSymbol side.
    public CompletableFuture<List<Either<SymbolInformation, DocumentSymbol>>> documentSymbol(DocumentSymbolParams params) {
        return CompletableFuture.supplyAsync(() -> {
            if (params == null || params.getTextDocument() == null) {
                return Collections.<Either<SymbolInformation, DocumentSymbol>>emptyList();
            }
            String text = sourcesMap.get(params.getTextDocument().getUri());
            List<DocumentSymbol> symbols = DRLDocumentSymbolHelper.symbols(text);
            List<Either<SymbolInformation, DocumentSymbol>> result = new ArrayList<>(symbols.size());
            for (DocumentSymbol symbol : symbols) {
                result.add(Either.forRight(symbol));
            }
            return result;
        });
    }

    @Override
    public CompletableFuture<DocumentDiagnosticReport> diagnostic(DocumentDiagnosticParams params) {
        return CompletableFuture.supplyAsync(() -> {
            List<Diagnostic> items = Collections.emptyList();
            if (params != null && params.getTextDocument() != null
                    && sourcesMap.containsKey(params.getTextDocument().getUri())) {
                String uri = params.getTextDocument().getUri();
                items = CompileDiagnostics.merge(validate(uri), compileDiagnostics.cachedFor(toPath(uri)));
            }
            return new DocumentDiagnosticReport(new RelatedFullDocumentDiagnosticReport(items));
        });
    }

    @Override
    public CompletableFuture<List<FoldingRange>> foldingRange(FoldingRangeRequestParams params) {
        return CompletableFuture.supplyAsync(() -> {
            if (params == null || params.getTextDocument() == null) {
                return Collections.<FoldingRange>emptyList();
            }
            String text = sourcesMap.get(params.getTextDocument().getUri());
            return DRLFoldingRangeHelper.foldingRanges(text);
        });
    }

    @Override
    public CompletableFuture<List<? extends TextEdit>> formatting(DocumentFormattingParams params) {
        return CompletableFuture.supplyAsync(() -> {
            List<TextEdit> edits = attempt(() -> computeFormattingEdits(params));
            return edits == null ? Collections.<TextEdit>emptyList() : edits;
        });
    }

    private List<TextEdit> computeFormattingEdits(DocumentFormattingParams params) {
        String text = sourcesMap.get(params.getTextDocument().getUri());
        if (text == null) {
            return Collections.emptyList();
        }
        FormatterOptions options = withRequestIndent(params.getOptions());
        DRLFormatter.FormatResult result = DRLFormatter.formatChecked(text, options);
        if (result.refused()) {
            // Never hand the editor questionable output; the log is the only trace
            // of why a Format Document did nothing.
            logger.info(() -> "Not formatting " + params.getTextDocument().getUri() + ": " + result.refusalReason());
            return Collections.emptyList();
        }
        Range whole = new Range(new Position(0, 0), new Position(Integer.MAX_VALUE, 0));
        return List.of(new TextEdit(whole, result.formatted()));
    }

    @Override
    public CompletableFuture<List<? extends TextEdit>> rangeFormatting(DocumentRangeFormattingParams params) {
        return CompletableFuture.supplyAsync(() -> {
            List<TextEdit> edits = attempt(() -> computeRangeFormattingEdits(params));
            return edits == null ? Collections.<TextEdit>emptyList() : edits;
        });
    }

    private List<TextEdit> computeRangeFormattingEdits(DocumentRangeFormattingParams params) {
        String text = sourcesMap.get(params.getTextDocument().getUri());
        if (text == null) {
            return Collections.emptyList();
        }
        FormatterOptions options = withRequestIndent(params.getOptions());
        DRLFormatter.FormatResult gate = DRLFormatter.formatChecked(text, options);
        if (gate.refused()) {
            logger.info(() -> "Not formatting " + params.getTextDocument().getUri() + ": " + gate.refusalReason());
            return Collections.emptyList();
        }
        Range selection = params.getRange();
        int endLine = selection.getEnd().getLine();
        // LSP 3.17, Range: "the end position is exclusive", so a selection ending
        // at the first column of a line does not include that line.
        if (selection.getEnd().getCharacter() == 0 && endLine > selection.getStart().getLine()) {
            endLine--;
        }
        DRLFormatter.RangeResult r = DRLFormatter.formatRange(text, selection.getStart().getLine(), endLine, options);
        if (r == null || r.text() == null || r.text().isEmpty()) {
            return Collections.emptyList(); // selection covers no whole statement
        }
        Range replaced = new Range(new Position(r.startLine(), 0), new Position(r.endLine() + 1, 0));
        return List.of(new TextEdit(replaced, r.text()));
    }

    /** The editor's tabSize/insertSpaces override the configured indent; nothing else. */
    private FormatterOptions withRequestIndent(FormattingOptions request) {
        FormatterOptions configured = formatterOptions;
        if (request == null) {
            return configured;
        }
        return configured.withIndent(request.getTabSize(), request.isInsertSpaces());
    }

    @Override
    public CompletableFuture<List<TypeHierarchyItem>> prepareTypeHierarchy(TypeHierarchyPrepareParams params) {
        return CompletableFuture.supplyAsync(() -> {
            if (params == null || params.getTextDocument() == null) {
                return Collections.<TypeHierarchyItem>emptyList();
            }
            String uri = params.getTextDocument().getUri();
            Path documentPath = toPath(uri);
            return DRLTypeHierarchyHelper.prepare(textForUri(uri), params.getPosition(), uri,
                    openSiblings(documentPath), classIndex, server.getBuildOutputDirs(),
                    javaSourceIndex);
        });
    }

    @Override
    public CompletableFuture<List<TypeHierarchyItem>> typeHierarchySupertypes(TypeHierarchySupertypesParams params) {
        return CompletableFuture.supplyAsync(() -> {
            if (params == null || params.getItem() == null) {
                return Collections.<TypeHierarchyItem>emptyList();
            }
            TypeHierarchyItem item = params.getItem();
            // Classpath items resolve via reflection and ignore the file text /
            // sibling buffers, so skip the (potentially large .java) disk read.
            boolean classpath = DRLTypeHierarchyHelper.isClasspathItem(item);
            return DRLTypeHierarchyHelper.supertypes(item,
                    classpath ? null : textForUri(item.getUri()),
                    classpath ? Collections.emptyMap() : openSiblings(toPath(item.getUri())),
                    classIndex, classMemberIndex, server.getBuildOutputDirs(),
                    javaSourceIndex);
        });
    }

    @Override
    public CompletableFuture<List<TypeHierarchyItem>> typeHierarchySubtypes(TypeHierarchySubtypesParams params) {
        return CompletableFuture.supplyAsync(() -> {
            if (params == null || params.getItem() == null) {
                return Collections.<TypeHierarchyItem>emptyList();
            }
            TypeHierarchyItem item = params.getItem();
            // Classpath subtypes aren't enumerable here (the helper returns empty),
            // so avoid the disk read and sibling scan for those.
            boolean classpath = DRLTypeHierarchyHelper.isClasspathItem(item);
            return DRLTypeHierarchyHelper.subtypes(item,
                    classpath ? null : textForUri(item.getUri()),
                    classpath ? Collections.emptyMap() : openSiblings(toPath(item.getUri())));
        });
    }

    @Override
    public CompletableFuture<Either<List<? extends Location>, List<? extends LocationLink>>> definition(DefinitionParams params) {
        return CompletableFuture.supplyAsync(() -> {
            String uri = params.getTextDocument().getUri();
            String text = sourcesMap.get(uri);
            Path documentPath = toPath(uri);
            List<Location> definitions = attempt(() -> DRLDefinitionHelper.findDefinitions(
                    uri, text, params.getPosition(), classIndex, server.getBuildOutputDirs(),
                    javaSourceIndex, openSiblings(documentPath)));
            return Either.forLeft(definitions == null ? List.of() : definitions);
        });
    }

    @Override
    public CompletableFuture<List<? extends Location>> references(ReferenceParams params) {
        return CompletableFuture.supplyAsync(() -> {
            if (params == null || params.getTextDocument() == null) {
                return Collections.<Location>emptyList();
            }
            String uri = params.getTextDocument().getUri();
            String text = sourcesMap.get(uri);
            Path documentPath = toPath(uri);
            boolean includeDeclaration =
                    params.getContext() != null && params.getContext().isIncludeDeclaration();
            return DRLReferencesHelper.references(uri, text, params.getPosition(),
                    openSiblings(documentPath), classIndex, server.getBuildOutputDirs(),
                    includeDeclaration);
        });
    }

    @Override
    public CompletableFuture<List<? extends CodeLens>> codeLens(CodeLensParams params) {
        return CompletableFuture.supplyAsync(() -> {
            if (params == null || params.getTextDocument() == null) {
                return Collections.<CodeLens>emptyList();
            }
            String uri = params.getTextDocument().getUri();
            String text = sourcesMap.get(uri);
            Path documentPath = toPath(uri);
            return DRLCodeLensHelper.codeLenses(uri, text, openSiblings(documentPath),
                    classIndex, server.getBuildOutputDirs());
        });
    }

    @Override
    public CompletableFuture<Either3<Range, PrepareRenameResult, PrepareRenameDefaultBehavior>>
            prepareRename(PrepareRenameParams params) {
        return CompletableFuture.supplyAsync(() -> {
            if (params == null || params.getTextDocument() == null) {
                return null;
            }
            String uri = params.getTextDocument().getUri();
            String text = sourcesMap.get(uri);
            Path documentPath = toPath(uri);
            DRLRenameHelper.Prepared prepared = DRLRenameHelper.prepare(uri, text, params.getPosition(),
                    openSiblings(documentPath), classIndex, server.getBuildOutputDirs());
            // null → the client refuses the rename (e.g. caret on a classpath type).
            return prepared == null
                    ? null
                    : Either3.forSecond(new PrepareRenameResult(prepared.range, prepared.placeholder));
        });
    }

    @Override
    public CompletableFuture<WorkspaceEdit> rename(RenameParams params) {
        return CompletableFuture.supplyAsync(() -> {
            if (params == null || params.getTextDocument() == null) {
                return null;
            }
            String uri = params.getTextDocument().getUri();
            String text = sourcesMap.get(uri);
            Path documentPath = toPath(uri);
            return DRLRenameHelper.rename(uri, text, params.getPosition(), params.getNewName(),
                    openSiblings(documentPath), classIndex, server.getBuildOutputDirs());
        });
    }

    @Override
    public CompletableFuture<List<Either<Command, CodeAction>>> codeAction(CodeActionParams params) {
        if (params == null || params.getTextDocument() == null || params.getRange() == null) {
            return CompletableFuture.completedFuture(Collections.emptyList());
        }
        String uri = params.getTextDocument().getUri();
        String text = sourcesMap.get(uri);
        if (text == null) {
            return CompletableFuture.completedFuture(Collections.emptyList());
        }
        Range requested = params.getRange();
        List<Diagnostic> contextDiagnostics =
                params.getContext() != null && params.getContext().getDiagnostics() != null
                        ? params.getContext().getDiagnostics()
                        : Collections.emptyList();
        boolean mvelOn = !"off".equals(System.getProperty("drools.lsp.lint.mvelPropertyAccess", "off")
                                 .trim().toLowerCase());
        return CompletableFuture.supplyAsync(() -> {
            // The request is scoped to a range; only offer fixes for the
            // diagnostics that actually overlap it (a null range never does).
            List<Diagnostic> inRange = new ArrayList<>();
            for (Diagnostic d : contextDiagnostics) {
                if (rangesOverlap(d.getRange(), requested)) {
                    inRange.add(d);
                }
            }
            List<Either<Command, CodeAction>> actions =
                    new ArrayList<>(buildUnknownTypeActions(uri, inRange));
            actions.addAll(buildDeprecatedConstructActions(uri, inRange));
            if (mvelOn) {
                actions.addAll(buildPropertyAccessActions(uri, text, requested, suppressionFor(uri, text)));
            }
            return actions;
        });
    }

    /**
     * Builds "Replace with '&lt;suggestion&gt;'" quick-fixes from the
     * unknown-type ({@code drools-type}) diagnostics the client passed in the
     * request context; the suggested name rides in each diagnostic's
     * {@code data}. Diagnostics without a suggestion (genuinely unknown, no
     * near-match) yield no fix.
     */
    static List<Either<Command, CodeAction>> buildUnknownTypeActions(
            String uri, List<Diagnostic> diagnostics) {
        return replacementActions(uri, diagnostics, "drools-type");
    }

    /**
     * Builds the migration quick-fixes for deprecated-construct
     * ({@code drools-deprecated}) diagnostics, whose replacement rides in
     * {@code data} the same way. A construct whose migration is not mechanical
     * — an annotation that must move or go — carries none and so offers no fix.
     */
    static List<Either<Command, CodeAction>> buildDeprecatedConstructActions(
            String uri, List<Diagnostic> diagnostics) {
        return replacementActions(uri, diagnostics, "drools-deprecated");
    }

    private static List<Either<Command, CodeAction>> replacementActions(
            String uri, List<Diagnostic> diagnostics, String source) {
        List<Either<Command, CodeAction>> actions = new ArrayList<>();
        for (Diagnostic d : diagnostics) {
            if (!source.equals(d.getSource())) {
                continue;
            }
            String suggestion = suggestionOf(d.getData());
            if (suggestion == null || suggestion.isBlank()) {
                continue;
            }
            // A null range can arrive from a deserialized client diagnostic; it
            // would produce an unusable TextEdit, so skip it.
            if (d.getRange() == null) {
                continue;
            }
            CodeAction ca = new CodeAction("Replace with '" + suggestion + "'");
            ca.setKind(CodeActionKind.QuickFix);
            ca.setDiagnostics(Collections.singletonList(d));
            ca.setEdit(workspaceEdit(uri,
                    Collections.singletonList(new TextEdit(d.getRange(), suggestion))));
            actions.add(Either.forRight(ca));
        }
        return actions;
    }

    /** The suggestion stashed in a diagnostic's {@code data} (String or gson primitive). */
    private static String suggestionOf(Object data) {
        if (data == null) {
            return null;
        }
        if (data instanceof String s) {
            return s;
        }
        if (data instanceof com.google.gson.JsonPrimitive primitive) {
            return primitive.getAsString();
        }
        return data.toString();
    }

    private DRLLintSuppression.SuppressionIndex suppressionFor(String uri, String text) {
        CachedSuppression cached = suppressionCache.get(uri);
        if (cached != null && text.equals(cached.text())) {
            return cached.index();
        }
        DRLLintSuppression.SuppressionIndex index =
                text.toLowerCase(Locale.ROOT).contains("@drl-lsp-lint:")
                        ? DRLDiagnosticHelper.parse(text).suppression
                        : new DRLLintSuppression.SuppressionIndex();
        suppressionCache.put(uri, new CachedSuppression(text, index));
        return index;
    }

    /**
     * Builds MVEL property-access quick-fixes for the requested range: one
     * per-call fix for every flagged getter that overlaps the cursor range,
     * plus a "convert all" fix when the file has more than one finding.
     * Package-private and static so it can be unit-tested without a live server.
     */
    static List<Either<Command, CodeAction>> buildPropertyAccessActions(
            String uri, String text, Range requested) {
        return buildPropertyAccessActions(uri, text, requested, null);
    }

    static List<Either<Command, CodeAction>> buildPropertyAccessActions(
            String uri, String text, Range requested,
            DRLLintSuppression.SuppressionIndex suppression) {
        List<TextEdit> edits;
        try {
            edits = suppression != null
                    ? DRLLintHelper.mvelPropertyAccessEdits(text, suppression)
                    : DRLLintHelper.mvelPropertyAccessEdits(text);
        } catch (Exception e) {
            return Collections.emptyList();
        }
        if (edits.isEmpty()) {
            return Collections.emptyList();
        }

        List<Either<Command, CodeAction>> actions = new ArrayList<>();
        for (TextEdit edit : edits) {
            if (!rangesOverlap(edit.getRange(), requested)) {
                continue;
            }
            CodeAction ca = new CodeAction(
                    "Use MVEL property access '" + edit.getNewText() + "'");
            ca.setKind(CodeActionKind.QuickFix);
            ca.setEdit(workspaceEdit(uri, Collections.singletonList(edit)));
            actions.add(Either.forRight(ca));
        }
        if (edits.size() > 1) {
            CodeAction all = new CodeAction(
                    "Convert all getter calls in this file to MVEL property access");
            all.setKind(CodeActionKind.QuickFix);
            all.setEdit(workspaceEdit(uri, new ArrayList<>(edits)));
            actions.add(Either.forRight(all));
        }
        return actions;
    }

    private static WorkspaceEdit workspaceEdit(String uri, List<TextEdit> edits) {
        WorkspaceEdit we = new WorkspaceEdit();
        Map<String, List<TextEdit>> changes = new LinkedHashMap<>();
        changes.put(uri, edits);
        we.setChanges(changes);
        return we;
    }

    private static boolean rangesOverlap(Range a, Range b) {
        if (a == null || b == null) {
            return false;
        }
        return !isStrictlyBefore(a.getEnd(), b.getStart())
                && !isStrictlyBefore(b.getEnd(), a.getStart());
    }

    private static boolean isStrictlyBefore(Position p, Position q) {
        if (p == null || q == null) {
            return false;
        }
        if (p.getLine() != q.getLine()) {
            return p.getLine() < q.getLine();
        }
        return p.getCharacter() < q.getCharacter();
    }

    @Override
    public void didClose(DidCloseTextDocumentParams params) {
        String uri = params.getTextDocument().getUri();
        removeSource(uri);
        compileDiagnostics.invalidate(toPath(uri));
    }

    @Override
    public void didSave(DidSaveTextDocumentParams params) {
        if (params == null || params.getTextDocument() == null) {
            return;
        }
        String uri = params.getTextDocument().getUri();
        if (!sourcesMap.containsKey(uri)) {
            return;
        }
        String text = params.getText() != null ? params.getText() : sourcesMap.get(uri);
        if (text == null) {
            return;
        }
        putSource(uri, text);
        compileDiagnostics.onDidSave(toPath(uri), text);
    }
}
