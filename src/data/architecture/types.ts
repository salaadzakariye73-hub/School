export type DocSectionId =
  | 'overview'
  | 'useCase'
  | 'classDiagram'
  | 'sequence'
  | 'activity'
  | 'component'
  | 'deployment'
  | 'mongodb'
  | 'technical'
  | 'analysis';

export interface DiagramLegendItem {
  symbol: string;
  label: string;
  meaning: string;
}

export interface UmlDiagramDefinition {
  id: string;
  section: Exclude<DocSectionId, 'overview' | 'mongodb' | 'technical' | 'analysis'>;
  title: string;
  subtitle: string;
  description: string;
  verifiedSources: string[];
  mermaidCode: string;
  legend: DiagramLegendItem[];
  highlights: string[];
}

export interface SchemaFieldDoc {
  name: string;
  type: string;
  required: boolean;
  defaultValue?: string;
  notes?: string;
  relationType?: 'objectId-ref' | 'embedded-doc' | 'embedded-array' | 'ref-array';
  target?: string;
}

export interface SchemaIndexDoc {
  keys: string;
  unique: boolean;
  purpose: string;
}

export type CollectionDomain =
  | 'core'
  | 'academics'
  | 'assessment'
  | 'finance'
  | 'operations';

export interface MongoCollectionDoc {
  id: string;
  modelName: string;
  collectionName: string;
  sourceFile: string;
  domain: CollectionDomain;
  summary: string;
  timestamps: boolean;
  fields: SchemaFieldDoc[];
  embeddedStructures: Array<{
    name: string;
    description: string;
    fields: string[];
  }>;
  relationships: Array<{
    field: string;
    target: string;
    kind: 'Referenced ObjectId' | 'Embedded Document';
    cardinality: '1:1' | '1:N' | 'M:N';
    notes: string;
  }>;
  indexes: SchemaIndexDoc[];
  validationRules: string[];
  queryPatterns: string[];
  performanceNotes: string;
}

export interface ApiGroupDoc {
  prefix: string;
  routeFile: string;
  allowedRoles: string[];
  endpoints: string[];
  authMode: 'Public' | 'JWT' | 'JWT + Role Guard' | 'JWT + Signed Cookie';
  summary: string;
}

export interface AssessmentItem {
  id: string;
  priority: 'High' | 'Medium' | 'Low';
  category: 'Security' | 'Scalability' | 'Data Modeling' | 'Reliability' | 'Operations';
  title: string;
  evidence: string;
  impact: string;
  recommendation: string;
}
