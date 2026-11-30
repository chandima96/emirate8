/** The workspace locks the slug on first publication and keeps it locked after withdrawal. */
export function hasPublished(listing: { status?: string; slugLocked?: boolean } | null | undefined) {
  return listing?.status === 'published' || listing?.slugLocked === true;
}

/** Keep the accepted listing answers and discard draft-only suggestions, undo history and AI badges. */
export function finishListingAutofill(listing: any) {
  listing.slugLocked = true;
  if (!listing.editor) return;
  const { ai: _review, ...editor } = listing.editor;
  if (editor.sources) {
    editor.sources = Object.fromEntries(Object.entries(editor.sources).filter(([, source]) => source !== 'ai'));
  }
  listing.editor = editor;
}
