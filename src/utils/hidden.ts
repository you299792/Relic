import { RelicItem } from '../types/models';

/** Set aside by the person: off Home and out of folders, but not deleted. */
export const isHidden = (item: RelicItem) => !!item.hiddenAt;

/** The change that hides a shown item, or brings a hidden one back. */
export const toggledHidden = (item: RelicItem) => ({
  hiddenAt: isHidden(item) ? null : new Date().toISOString(),
});
