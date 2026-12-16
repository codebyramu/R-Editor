function getIds(clip, stackKey, singleKey) {
  if (Array.isArray(clip[stackKey])) return clip[stackKey].filter((id) => id && id !== 'none');
  const id = clip[singleKey];
  return id && id !== 'none' ? [id] : [];
}

export function getEffectStack(clip) {
  return getIds(clip, 'effectStack', 'effectPreset');
}

export function getFilterStack(clip) {
  return getIds(clip, 'filterStack', 'filterPreset');
}

function toggleId(clip, stackKey, singleKey, id) {
  const ids = getIds(clip, stackKey, singleKey);
  if (id === 'none') ids.length = 0;
  else if (ids.includes(id)) ids.splice(ids.indexOf(id), 1);
  else ids.push(id);
  clip[stackKey] = ids;
  clip[singleKey] = ids.at(-1) || 'none';
  return ids;
}

export function toggleEffectStack(clip, id) {
  return toggleId(clip, 'effectStack', 'effectPreset', id);
}

export function toggleFilterStack(clip, id) {
  return toggleId(clip, 'filterStack', 'filterPreset', id);
}
