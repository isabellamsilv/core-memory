export type ContextBlock = Readonly<{
  key: string;
  content: string;
  required?: boolean;
  priority?: number;
  ordinal?: number;
}>;

export type AssembledContext = Readonly<{
  text: string;
  usedChars: number;
  includedKeys: readonly string[];
  excludedKeys: readonly string[];
}>;

export type ContextAssemblyOptions = Readonly<{
  maxChars: number;
  separator?: string;
}>;

export function assembleContext(
  blocks: readonly ContextBlock[],
  options: ContextAssemblyOptions
): AssembledContext {
  if (!Number.isSafeInteger(options.maxChars) || options.maxChars < 1) throw new Error('context_budget_invalid');
  if (!Array.isArray(blocks) || blocks.some(block => !block?.key?.trim() || !block.content?.trim())) {
    throw new Error('context_block_invalid');
  }
  if (new Set(blocks.map(block => block.key)).size !== blocks.length) throw new Error('context_block_duplicate');

  const separator = options.separator ?? '\n\n';
  const indexed = blocks.map((block, index) => ({ block, index }));
  const required = indexed.filter(entry => entry.block.required).sort((left, right) =>
    (left.block.ordinal ?? left.index) - (right.block.ordinal ?? right.index));
  const optional = indexed.filter(entry => !entry.block.required).sort((left, right) =>
    (right.block.priority ?? 0) - (left.block.priority ?? 0)
      || (left.block.ordinal ?? left.index) - (right.block.ordinal ?? right.index)
      || left.block.key.localeCompare(right.block.key));

  const selected: ContextBlock[] = [];
  let usedChars = 0;
  const append = (block: ContextBlock): boolean => {
    const addition = block.content.trim().length + (selected.length ? separator.length : 0);
    if (usedChars + addition > options.maxChars) return false;
    selected.push(block);
    usedChars += addition;
    return true;
  };

  for (const entry of required) if (!append(entry.block)) throw new Error('context_required_blocks_exceed_budget');
  for (const entry of optional) append(entry.block);

  const included = new Set(selected.map(block => block.key));
  return Object.freeze({
    text: selected.map(block => block.content.trim()).join(separator),
    usedChars,
    includedKeys: Object.freeze(selected.map(block => block.key)),
    excludedKeys: Object.freeze(blocks.filter(block => !included.has(block.key)).map(block => block.key))
  });
}

