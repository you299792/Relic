import React from 'react';
import { ItemFeed } from '../components/items/item-feed';
import { useItems } from '../hooks/useItems';
import { isHidden } from '../utils/hidden';
import { goBackOr } from '../utils/nav';

export default function HiddenScreen() {
  const { items, deleteItem } = useItems();
  const hidden = items.filter(isHidden);

  return (
    <ItemFeed
      title="Hidden"
      subtitle={`${hidden.length} ${hidden.length === 1 ? 'item' : 'items'}`}
      items={hidden}
      onBack={() => goBackOr('/menu')}
      onDeleteItem={deleteItem}
      emptyHint="Choose Hide in an item's menu to set it aside without deleting it."
    />
  );
}
