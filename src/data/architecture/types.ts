export type UmlSectionId =
  | 'useCase'
  | 'classDiagram'
  | 'sequence'
  | 'activity'
  | 'component'
  | 'deployment';

export interface DiagramLegendItem {
  symbol: string;
  label: string;
  meaning: string;
}

export interface UmlDiagramDefinition {
  id: string;
  section: UmlSectionId;
  title: string;
  subtitle: string;
  description: string;
  verifiedSources: string[];
  mermaidCode: string;
  legend: DiagramLegendItem[];
  highlights: string[];
}
