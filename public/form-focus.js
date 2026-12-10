export function captureFormFocus(root) {
  const field = root.ownerDocument.activeElement;
  if (!field?.id || !root.contains(field) || !['INPUT','TEXTAREA','SELECT'].includes(field.tagName)) return null;
  let range = null;
  try { if (typeof field.selectionStart === 'number') range = [field.selectionStart, field.selectionEnd, field.selectionDirection]; } catch {}
  return { id: field.id, value: field.value, range };
}
export function restoreFormFocus(root, saved) {
  if (!saved) return;
  const field = root.ownerDocument.getElementById(saved.id);
  if (!field || !root.contains(field)) return;
  field.value = saved.value; field.focus({ preventScroll: true });
  if (saved.range) try { field.setSelectionRange(...saved.range); } catch {}
}
