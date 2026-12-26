import {
  metadataExtension,
  relationMetaExtension,
  relationRuleExtension,
  syntaxExtension,
} from '../extensions.ts';
import { runPipeline, type Extension } from '../mod.ts';

export const standardExtensions: Array<Extension> = [
  metadataExtension,
  syntaxExtension,
  relationMetaExtension,
  relationRuleExtension,
];

export function extract(markdown: string, filename = '<test>'): ReturnType<typeof runPipeline> {
  return runPipeline(markdown, filename, standardExtensions);
}
