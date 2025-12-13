"use client";

import { useState } from "react";
import { generateKeyBetween } from "fractional-indexing";

interface Item {
  id: string;
  text: string;
  order: string;
}

export default function Home() {
  const [items, setItems] = useState<Item[]>([
    { id: "1", text: "Task 1", order: generateKeyBetween(null, null) },
    { id: "2", text: "Task 2", order: generateKeyBetween(generateKeyBetween(null, null), null) },
    { id: "3", text: "Task 3", order: generateKeyBetween(generateKeyBetween(generateKeyBetween(null, null), null), null) },
  ]);

  const [draggedItem, setDraggedItem] = useState<Item | null>(null);

  const handleDragStart = (item: Item) => {
    setDraggedItem(item);
  };

  const handleDragOver = (e: React.DragEvent<HTMLDivElement>) => {
    e.preventDefault();
  };

  const handleDrop = (targetItem: Item) => {
    if (!draggedItem || draggedItem.id === targetItem.id) return;

    const sortedItems = [...items].sort((a, b) =>
      a.order < b.order ? -1 : a.order > b.order ? 1 : 0
    );
    const draggedIndex = sortedItems.findIndex((item) => item.id === draggedItem.id);
    const targetIndex = sortedItems.findIndex((item) => item.id === targetItem.id);

    let newOrder: string;

    if (draggedIndex < targetIndex) {
      // Moving down
      const nextItem = sortedItems[targetIndex + 1];
      newOrder = generateKeyBetween(targetItem.order, nextItem?.order || null);
    } else {
      // Moving up
      const prevItem = sortedItems[targetIndex - 1];
      newOrder = generateKeyBetween(prevItem?.order || null, targetItem.order);
    }

    setItems((prev) =>
      prev.map((item) =>
        item.id === draggedItem.id ? { ...item, order: newOrder } : item
      )
    );

    setDraggedItem(null);
  };

  const addItem = () => {
    const sortedItems = [...items].sort((a, b) =>
      a.order < b.order ? -1 : a.order > b.order ? 1 : 0
    );
    const lastOrder = sortedItems[sortedItems.length - 1]?.order || null;
    const newOrder = generateKeyBetween(lastOrder, null);

    setItems([
      ...items,
      {
        id: Date.now().toString(),
        text: `Task ${items.length + 1}`,
        order: newOrder,
      },
    ]);
  };

  const sortedItems = [...items].sort((a, b) =>
    a.order < b.order ? -1 : a.order > b.order ? 1 : 0
  );

  return (
    <div className="flex min-h-screen items-center justify-center bg-zinc-50 font-sans dark:bg-black">
      <main className="flex w-full max-w-3xl flex-col gap-8 py-16 px-8 bg-white dark:bg-zinc-900 rounded-lg shadow-lg">
        <div className="flex flex-col gap-4">
          <h1 className="text-3xl font-bold text-zinc-900 dark:text-zinc-50">
            Drag & Drop with Fractional Indexing
          </h1>
          <p className="text-zinc-600 dark:text-zinc-400">
            Drag items to reorder them. The order is maintained using fractional indexing.
          </p>
        </div>

        <button
          onClick={addItem}
          className="px-4 py-2 bg-blue-600 text-white rounded-lg hover:bg-blue-700 transition-colors"
        >
          Add Item
        </button>

        <div className="flex flex-col gap-2">
          {sortedItems.map((item) => (
            <div
              key={item.id}
              draggable
              onDragStart={() => handleDragStart(item)}
              onDragOver={handleDragOver}
              onDrop={() => handleDrop(item)}
              className="flex items-center justify-between p-4 bg-zinc-100 dark:bg-zinc-800 rounded-lg cursor-move hover:bg-zinc-200 dark:hover:bg-zinc-700 transition-colors"
            >
              <span className="text-zinc-900 dark:text-zinc-50">{item.text}</span>
              <span className="text-xs text-zinc-500 dark:text-zinc-400 font-mono">
                {item.order}
              </span>
            </div>
          ))}
        </div>
      </main>
    </div>
  );
}
