export function sameSlot(slot, clip) {
  return !!slot && !!clip && slot.id === clip.id && slot.locale === clip.locale && slot.caption === clip.caption
}

export function approvedClip(slot, clips, enabled = true) {
  return enabled ? clips.find(clip => sameSlot(slot, clip) && clip.consent && clip.previewed) : undefined
}
