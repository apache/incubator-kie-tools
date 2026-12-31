<!--
   Licensed to the Apache Software Foundation (ASF) under one
   or more contributor license agreements.  See the NOTICE file
   distributed with this work for additional information
   regarding copyright ownership.  The ASF licenses this file
   to you under the Apache License, Version 2.0 (the
   "License"); you may not use this file except in compliance
   with the License.  You may obtain a copy of the License at
     http://www.apache.org/licenses/LICENSE-2.0
   Unless required by applicable law or agreed to in writing,
   software distributed under the License is distributed on an
   "AS IS" BASIS, WITHOUT WARRANTIES OR CONDITIONS OF ANY
   KIND, either express or implied.  See the License for the
   specific language governing permissions and limitations
   under the License.
-->

## @kie-tools/bpmn-marshaller

A type-safe marshaller for XML <--> JSON conversation for BPMN workflows.

Features include:

- Full compatibility with the BPMN 2.0.2 specification through the specification's BPMN20 XSD files.
- Out-of-the-box Drools extensions compatible with the jBPM Workflow Engine.
  > See [EXTENSIONS.md](../bpmn-editor/docs/EXTENSIONS.md) for complete documentation of all extension points.
- Auto-generated TypeScript type definitions for a JSON-friendly representation of BPMN workflows (using [`@kie-tools/xml-parser-ts-codegen`](../xml-parser-ts-codegen/)).

---

### Generating types from source

Run `pnpm build:codegen` from this package after building the XML parser and its code generator.
The first run downloads the schemas from `www.omg.org`. If the download fails, the build tries
the [OMG BPM+ Taskforces mirror](https://github.com/omg-bpm-taskforces/omg-bpm-specs/tree/2e4f874b14e41a9f401a3a0bbb959482c39d8575/BPMN).
Both sources must match the same SHA-256 checksums.
Later runs reuse verified files in `target/omg`. Compatibility changes are applied under `target/schemas`
during generation. Only the generated TypeScript goes into `src/schemas` for these models.

### Usage

```ts
import { BPMN20__tDefinitions } from "@kie-tools/bpmn-marshaller/dist/schemas/bpmn-2_0/ts-gen/types";
import { getMarshaller } from "@kie-tools/bpmn-marshaller";

const marshaller = getMarshaller(`<?xml version="1.0" encoding="UTF-8" ?>
<definitions xmlns="http://www.omg.org/spec/BPMN/20100524/MODEL" id="_bpmn_1" targetNamespace="http://kie.apache.org/bpmn/_bpmn_1">
  <itemDefinition id="_foo_item_definition" structureRef="org.acme.Foo" />
</definitions>
`);

// Parse from XML to JSON
const json = marshaller.parser.parse();
const bpmn: BPMN20__tDefinitions = json.definitions;

// Modify
bpmn.rootElement ??= [];
bpmn.rootElement.push({
  __$$element: "itemDefinition",
  "@_id": "_bar_item_definition",
  "@_structureRef": "org.acme.Bar",
});

// Build from JSON to XML
const xml = marshaller.builder.build(json);
```

---

Apache KIE (incubating) is an effort undergoing incubation at The Apache Software
Foundation (ASF), sponsored by the name of Apache Incubator. Incubation is
required of all newly accepted projects until a further review indicates that
the infrastructure, communications, and decision making process have stabilized
in a manner consistent with other successful ASF projects. While incubation
status is not necessarily a reflection of the completeness or stability of the
code, it does indicate that the project has yet to be fully endorsed by the ASF.

Some of the incubating project’s releases may not be fully compliant with ASF
policy. For example, releases may have incomplete or un-reviewed licensing
conditions. What follows is a list of known issues the project is currently
aware of (note that this list, by definition, is likely to be incomplete):

- Some files, particularly test files, and those not supporting comments, may
  be missing the ASF Licensing Header

If you are planning to incorporate this work into your product/project, please
be aware that you will need to conduct a thorough licensing review to determine
the overall implications of including this work. For the current status of this
project through the Apache Incubator visit:
https://incubator.apache.org/projects/kie.html
