/*
 * Licensed to the Apache Software Foundation (ASF) under one
 * or more contributor license agreements.  See the NOTICE file
 * distributed with this work for additional information
 * regarding copyright ownership.  The ASF licenses this file
 * to you under the Apache License, Version 2.0 (the
 * "License"); you may not use this file except in compliance
 * with the License.  You may obtain a copy of the License at
 *
 *  http://www.apache.org/licenses/LICENSE-2.0
 *
 * Unless required by applicable law or agreed to in writing,
 * software distributed under the License is distributed on an
 * "AS IS" BASIS, WITHOUT WARRANTIES OR CONDITIONS OF ANY
 * KIND, either express or implied.  See the License for the
 * specific language governing permissions and limitations
 * under the License.
 */

const { JSDOM } = require("jsdom");
const { generate } = require("../../../scripts/omg-schemas");

// The engine reads substitutions in this order. See BPMNSemanticModule in jBPM.
const elementOrder = `baseElement dataState property lane auditing categoryValue category monitoring flowElement
eventDefinition dataAssociation dataOutputAssociation flowNode event dataOutput outputSet catchEvent
startEvent dataInput dataInputAssociation inputSet throwEvent endEvent gateway exclusiveGateway
inclusiveGateway parallelGateway eventBasedGateway baseElementWithMixedContent expression complexGateway
ioSpecification loopCharacteristics resourceParameterBinding resourceRole activity task script scriptTask
ioBinding callableElement globalTask globalScriptTask rendering userTask manualTask serviceTask sendTask
receiveTask businessRuleTask callActivity laneSet subProcess adHocSubProcess intermediateThrowEvent
intermediateCatchEvent boundaryEvent dataObject transaction sequenceFlow rootElement itemDefinition
message signal interface operation escalation error dataStore dataStoreReference artifact association
documentation textAnnotation correlationProperty formalExpression correlationPropertyRetrievalExpression
participantMultiplicity participant messageFlow messageFlowAssociation correlationKey conversationNode
conversationAssociation participantAssociation conversationLink collaboration correlationPropertyBinding
correlationSubscription assignment choreographyActivity callChoreography callConversation choreography
choreographyTask compensateEventDefinition implicitThrowEvent complexBehaviorDefinition
conditionalEventDefinition conversation dataObjectReference endPoint errorEventDefinition
escalationEventDefinition extension globalBusinessRuleTask globalChoreographyTask globalConversation
globalManualTask globalUserTask group performer humanPerformer linkEventDefinition messageEventDefinition
multiInstanceLoopCharacteristics partnerEntity partnerRole potentialOwner process relationship
resourceParameter resource resourceAssignmentExpression signalEventDefinition standardLoopCharacteristics
subChoreography subConversation terminateEventDefinition timerEventDefinition`.split(/\s+/);

const simpleTypeOrder = [
  "tGatewayDirection",
  "tEventBasedGatewayType",
  "tImplementation",
  "tAdHocOrdering",
  "tTransactionMethod",
  "tItemKind",
  "tAssociationDirection",
  "tChoreographyLoopType",
  "tMultiInstanceFlowCondition",
  "tProcessType",
  "tRelationshipDirection",
];

function adaptSemanticSchema(xml) {
  const dom = new JSDOM(xml, { contentType: "application/xml" });
  const doc = dom.window.document;
  const schema = doc.documentElement;
  const types = new Map();
  const elements = new Map();
  for (const node of Array.from(schema.children)) {
    if (node.localName === "complexType") types.set(node.getAttribute("name"), node);
    if (node.localName === "element") elements.set(node.getAttribute("name"), node);
  }

  function append(parent, tag, attrs, before = null) {
    const child = doc.createElementNS(schema.lookupNamespaceURI("xsd"), "xsd:" + tag);
    for (const [name, value] of Object.entries(attrs)) child.setAttribute(name, value);
    parent.insertBefore(child, before);
    return child;
  }

  // Inline extension elements so codegen preserves type-safe KIE extensions.
  for (const name of ["tBaseElement", "tBaseElementWithMixedContent"]) {
    const ref = types.get(name).querySelector('[ref="extensionElements"]');
    ref.removeAttribute("ref");
    ref.setAttribute("name", "extensionElements");
    const inline = types.get("tExtensionElements").cloneNode(true);
    inline.removeAttribute("name");
    ref.appendChild(inline);
  }
  const text = types.get("tTextAnnotation").querySelector('[ref="text"]');
  text.removeAttribute("ref");
  text.setAttribute("name", "text");
  text.setAttribute("type", "xsd:string");

  const sequence = (name) => types.get(name).getElementsByTagName("xsd:sequence")[0];
  const assignment = sequence("tAssignment");
  for (const field of assignment.children) field.setAttribute("type", "tFormalExpression");
  for (const name of ["inputName", "inputDataType", "inputSource", "outputName", "outputDataType", "outputTarget"]) {
    append(assignment, "element", { name, type: "xsd:string", minOccurs: "0", maxOccurs: "unbounded" });
  }
  const task = sequence("tGlobalUserTask");
  const rendering = task.firstElementChild;
  const implementation = task.nextElementSibling;
  for (const name of ["taskName", "subject", "content", "priority"]) {
    append(task, "element", { name, type: "xsd:string", minOccurs: "0", maxOccurs: "1" }, rendering);
  }
  append(task.parentNode, "attribute", { name: "description", type: "xsd:string", use: "optional" }, implementation);
  append(task.parentNode, "attribute", { name: "skippable", type: "xsd:boolean", default: "false" }, implementation);

  // The two inlined elements and the unsupported cancel event have no top-level declarations in KIE.
  const simpleTypes = Array.from(schema.children).filter((child) => child.localName === "simpleType");
  schema.replaceChildren();
  for (const name of elementOrder) {
    const element = elements.get(name);
    schema.appendChild(element);
    schema.appendChild(types.get(element.getAttribute("type")));
  }
  for (const name of simpleTypeOrder) {
    schema.appendChild(simpleTypes.find((type) => type.getAttribute("name") === name));
  }
  return new dom.window.XMLSerializer().serializeToString(doc);
}

const resources = ["BPMN20", "BPMNDI", "DC", "DI", "Semantic"].map((name) => `BPMN/20100501/${name}.xsd`);
generate("bpmn-2_0", "BPMN20.xsd", "definitions", resources, (schemas) => {
  schemas.set("Semantic.xsd", adaptSemanticSchema(schemas.get("Semantic.xsd")));
});
