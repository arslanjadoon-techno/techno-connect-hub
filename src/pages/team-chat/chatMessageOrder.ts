type SequencedMessage = {
  authorId?: unknown;
  author_id?: unknown;
  clientSequence?: unknown;
  metadata?: { clientSequence?: unknown } | null;
};

export const compareChatMessageClientSequence = (
  first: SequencedMessage,
  second: SequencedMessage,
): number | null => {
  const firstAuthorId = String(first.authorId ?? first.author_id ?? "");
  const secondAuthorId = String(second.authorId ?? second.author_id ?? "");
  const firstSequence = Number(first.clientSequence ?? first.metadata?.clientSequence);
  const secondSequence = Number(second.clientSequence ?? second.metadata?.clientSequence);

  if (
    !firstAuthorId ||
    firstAuthorId !== secondAuthorId ||
    !Number.isFinite(firstSequence) ||
    !Number.isFinite(secondSequence) ||
    firstSequence === secondSequence
  ) {
    return null;
  }

  return firstSequence - secondSequence;
};
