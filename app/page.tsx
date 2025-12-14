"use client";

import { useState, useEffect } from "react";
import { generateKeyBetween } from "fractional-indexing";
import { useLiveQuery } from "dexie-react-hooks";
import { db, type Item } from "./db";
import { supabase } from "@/lib/supabase";
import { useAutoRefresh } from "./hooks/useAutoRefresh";
import { UpdateBanner } from "./components/UpdateBanner";

export default function Home() {
  // Check for new version
  const newVersionAvailable = useAutoRefresh(60000); // Check every 60 seconds
  
  // Use useLiveQuery for realtime data fetching
  const items = useLiveQuery(() => db.items.toArray()) ?? [];
  const [draggedItem, setDraggedItem] = useState<Item | null>(null);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [editText, setEditText] = useState("");
  const [username, setUsername] = useState("");
  const [showSuccess, setShowSuccess] = useState(false);
  const [newItemText, setNewItemText] = useState("");
  const [addingPosition, setAddingPosition] = useState<'top' | 'bottom' | null>(null);

  // Initialize with default items if database is empty, and sync from Supabase
  useEffect(() => {
    const initializeItems = async () => {
      // Fetch items from Supabase
      const { data: supabaseItems, error } = await supabase
        .from("items")
        .select("*")
        .order("order", { ascending: true });

      if (error) {
        console.error("Error fetching from Supabase:", error);
        return;
      }

      if (supabaseItems && supabaseItems.length > 0) {
        // Sync Supabase items to IndexedDB
        await db.items.clear();
        await db.items.bulkAdd(supabaseItems.map(item => ({
          id: item.id,
          text: item.text,
          order: item.order,
          updatedby: item.updatedby,
          completed: item.completed || false
        })));
      } else {
        // Initialize with default items if both are empty
        const localCount = await db.items.count();
        if (localCount === 0) {
          const defaultItems = [
            { id: "1", text: "Task 1", order: generateKeyBetween(null, null), completed: false },
            { id: "2", text: "Task 2", order: generateKeyBetween(generateKeyBetween(null, null), null), completed: false },
            { id: "3", text: "Task 3", order: generateKeyBetween(generateKeyBetween(generateKeyBetween(null, null), null), null), completed: false },
          ];
          await db.items.bulkAdd(defaultItems);
          // Also add to Supabase
          await supabase.from("items").insert(defaultItems);
        }
      }
    };

    initializeItems();

    // Setup realtime subscription
    const channel = supabase
      .channel("items-changes")
      .on(
        "postgres_changes",
        { event: "*", schema: "public", table: "items" },
        async (payload) => {
          console.log("Change received!", payload);

          if (payload.eventType === "INSERT") {
            const newItem = payload.new as { id: string; text: string; order: string; updatedby?: string; completed?: boolean };
            await db.items.put({ id: newItem.id, text: newItem.text, order: newItem.order, updatedby: newItem.updatedby, completed: newItem.completed || false });
          } else if (payload.eventType === "UPDATE") {
            const updatedItem = payload.new as { id: string; text: string; order: string; updatedby?: string; completed?: boolean };
            await db.items.update(updatedItem.id, { text: updatedItem.text, order: updatedItem.order, updatedby: updatedItem.updatedby, completed: updatedItem.completed });
          } else if (payload.eventType === "DELETE") {
            const oldItem = payload.old as { id: string };
            await db.items.delete(oldItem.id);
          }
        }
      )
      .subscribe();

    return () => {
      supabase.removeChannel(channel);
    };
  }, []);

  const handleDragStart = (item: Item) => {
    setDraggedItem(item);
  };

  const handleDragOver = (e: React.DragEvent<HTMLDivElement>) => {
    e.preventDefault();
  };

  const handleDrop = async (targetItem: Item) => {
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

    // Update in IndexedDB
    await db.items.update(draggedItem.id, { order: newOrder });

    // Sync to Supabase
    await supabase
      .from("items")
      .update({ order: newOrder, updatedby: username || "Anonymous" })
      .eq("id", draggedItem.id);

    setDraggedItem(null);
  };

  const startAddItem = (position: 'top' | 'bottom') => {
    setAddingPosition(position);
    setNewItemText("");
  };

  const cancelAddItem = () => {
    setAddingPosition(null);
    setNewItemText("");
  };

  const confirmAddItem = async () => {
    if (!newItemText.trim() || !addingPosition) return;

    const sortedItems = [...items].sort((a, b) =>
      a.order < b.order ? -1 : a.order > b.order ? 1 : 0
    );

    let newOrder: string;
    if (addingPosition === 'top') {
      const firstOrder = sortedItems[0]?.order || null;
      newOrder = generateKeyBetween(null, firstOrder);
    } else {
      const lastOrder = sortedItems[sortedItems.length - 1]?.order || null;
      newOrder = generateKeyBetween(lastOrder, null);
    }

    const newItem = {
      id: Date.now().toString(),
      text: newItemText.trim(),
      order: newOrder,
      updatedby: username || "Anonymous",
      completed: false,
    };

    // Add to IndexedDB
    await db.items.add(newItem);

    // Sync to Supabase
    await supabase.from("items").insert([newItem]);

    // Reset state
    setAddingPosition(null);
    setNewItemText("");

    // Show success indicator
    setShowSuccess(true);
    setTimeout(() => setShowSuccess(false), 2000);
  };

  const handleNewItemKeyDown = (e: React.KeyboardEvent<HTMLInputElement>) => {
    if (e.key === "Enter") {
      confirmAddItem();
    } else if (e.key === "Escape") {
      cancelAddItem();
    }
  };

  const handleEditStart = (item: Item) => {
    setEditingId(item.id);
    setEditText(item.text);
  };

  const handleEditSave = async (itemId: string) => {
    if (editText.trim()) {
      // Update in IndexedDB
      await db.items.update(itemId, { text: editText.trim() });

      // Sync to Supabase
      await supabase
        .from("items")
        .update({ text: editText.trim(), updatedby: username || "Anonymous" })
        .eq("id", itemId);
    }
    setEditingId(null);
    setEditText("");
  };

  const handleEditCancel = () => {
    setEditingId(null);
    setEditText("");
  };

  const handleKeyDown = (e: React.KeyboardEvent<HTMLInputElement>, itemId: string) => {
    if (e.key === "Enter") {
      handleEditSave(itemId);
    } else if (e.key === "Escape") {
      handleEditCancel();
    }
  };

  const handleDelete = async (itemId: string, e: React.MouseEvent) => {
    e.stopPropagation();

    // Delete from IndexedDB
    await db.items.delete(itemId);

    // Sync to Supabase
    await supabase.from("items").delete().eq("id", itemId);
  };

  const handleToggleComplete = async (itemId: string, currentCompleted: boolean) => {
    const newCompleted = !currentCompleted;

    // Update in IndexedDB
    await db.items.update(itemId, { completed: newCompleted });

    // Sync to Supabase
    await supabase
      .from("items")
      .update({ completed: newCompleted, updatedby: username || "Anonymous" })
      .eq("id", itemId);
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
            Drag items to reorder them. Click on a task name to edit it.
          </p>
          <div className="flex flex-col gap-2">
            <label htmlFor="username" className="text-sm font-medium text-zinc-700 dark:text-zinc-300">
              Your Username
            </label>
            <input
              id="username"
              type="text"
              value={username}
              onChange={(e) => setUsername(e.target.value)}
              placeholder="Enter your name..."
              className="px-3 py-2 bg-white dark:bg-zinc-800 text-zinc-900 dark:text-zinc-50 border border-zinc-300 dark:border-zinc-700 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500"
            />
          </div>
          <div className="flex items-center gap-2 px-3 py-2 bg-green-50 dark:bg-green-900/20 border border-green-200 dark:border-green-800 rounded-lg">
            <span className="flex h-2 w-2 relative">
              <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-green-400 opacity-75"></span>
              <span className="relative inline-flex rounded-full h-2 w-2 bg-green-500"></span>
            </span>
            <span className="text-sm text-green-700 dark:text-green-300 font-medium">
              Realtime sync enabled • Open in multiple tabs to see live updates
            </span>
          </div>
        </div>

        <div className="flex flex-col gap-3">
          {addingPosition ? (
            <div className="flex flex-col gap-2 p-4 bg-blue-50 dark:bg-blue-900/20 border-2 border-blue-300 dark:border-blue-700 rounded-lg">
              <label className="text-sm font-medium text-blue-900 dark:text-blue-300">
                {addingPosition === 'top' ? 'Add to Top' : 'Add to Bottom'}
              </label>
              <input
                type="text"
                value={newItemText}
                onChange={(e) => setNewItemText(e.target.value)}
                onKeyDown={handleNewItemKeyDown}
                placeholder="Enter item name..."
                autoFocus
                className="px-3 py-2 bg-white dark:bg-zinc-800 text-zinc-900 dark:text-zinc-50 border border-zinc-300 dark:border-zinc-700 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500"
              />
              <div className="flex gap-2">
                <button
                  onClick={confirmAddItem}
                  disabled={!newItemText.trim()}
                  className="flex-1 px-4 py-2 bg-blue-600 text-white rounded-lg hover:bg-blue-700 transition-colors disabled:bg-zinc-400 disabled:cursor-not-allowed"
                >
                  Add Item
                </button>
                <button
                  onClick={cancelAddItem}
                  className="flex-1 px-4 py-2 bg-zinc-200 dark:bg-zinc-700 text-zinc-900 dark:text-zinc-50 rounded-lg hover:bg-zinc-300 dark:hover:bg-zinc-600 transition-colors"
                >
                  Cancel
                </button>
              </div>
            </div>
          ) : (
            <div className="flex flex-col sm:flex-row items-start sm:items-center gap-3">
              <div className="flex gap-2 w-full sm:w-auto">
                <button
                  onClick={() => startAddItem('top')}
                  className="flex-1 sm:flex-none px-4 py-2 bg-blue-600 text-white rounded-lg hover:bg-blue-700 transition-colors"
                >
                  Add to Top
                </button>
                <button
                  onClick={() => startAddItem('bottom')}
                  className="flex-1 sm:flex-none px-4 py-2 bg-blue-600 text-white rounded-lg hover:bg-blue-700 transition-colors"
                >
                  Add to Bottom
                </button>
              </div>
              {showSuccess && (
                <div className="px-3 py-2 bg-green-100 dark:bg-green-900/30 border border-green-300 dark:border-green-700 text-green-800 dark:text-green-300 text-sm rounded-lg shadow-lg animate-fade-in flex items-center gap-2">
                  <span>✓</span>
                  <span>Item added successfully!</span>
                </div>
              )}
            </div>
          )}
        </div>

        <div className="flex flex-col gap-2">
          {sortedItems.map((item) => (
            <div
              key={item.id}
              draggable={editingId !== item.id}
              onDragStart={() => handleDragStart(item)}
              onDragOver={handleDragOver}
              onDrop={() => handleDrop(item)}
              className="flex items-center justify-between gap-4 p-4 bg-zinc-100 dark:bg-zinc-800 rounded-lg cursor-move hover:bg-zinc-200 dark:hover:bg-zinc-700 transition-colors"
            >
              <div className="flex-1 flex items-center gap-4 min-w-0">
                <input
                  type="checkbox"
                  checked={item.completed || false}
                  onChange={() => handleToggleComplete(item.id, item.completed || false)}
                  className="w-5 h-5 cursor-pointer rounded border-zinc-300 dark:border-zinc-600 text-blue-600 focus:ring-2 focus:ring-blue-500"
                  title={item.completed ? "Mark as incomplete" : "Mark as complete"}
                />
                {editingId === item.id ? (
                  <input
                    type="text"
                    value={editText}
                    onChange={(e) => setEditText(e.target.value)}
                    onBlur={() => handleEditSave(item.id)}
                    onKeyDown={(e) => handleKeyDown(e, item.id)}
                    autoFocus
                    className="flex-1 bg-white dark:bg-zinc-700 text-zinc-900 dark:text-zinc-50 px-2 py-1 rounded border-2 border-blue-500 focus:outline-none"
                  />
                ) : (
                  <div className="flex flex-col gap-1 min-w-0 flex-1">
                    <span
                      className={`text-zinc-900 dark:text-zinc-50 cursor-pointer hover:text-blue-600 dark:hover:text-blue-400 truncate block ${item.completed ? "line-through opacity-60" : ""
                        }`}
                      onClick={() => handleEditStart(item)}
                      title={item.text}
                    >
                      {item.text}
                    </span>
                    {item.updatedby && (
                      <span className="text-xs text-zinc-500 dark:text-zinc-400 truncate" title={`Updated by ${item.updatedby}`}>
                        Updated by {item.updatedby}
                      </span>
                    )}
                  </div>
                )}
              </div>
              <div className="flex items-center gap-3">
                <span className="text-xs text-zinc-500 dark:text-zinc-400 font-mono">
                  {item.order}
                </span>
                <button
                  onClick={(e) => handleDelete(item.id, e)}
                  className="px-2 py-1 text-red-600 hover:text-red-700 dark:text-red-400 dark:hover:text-red-300 hover:bg-red-50 dark:hover:bg-red-900/20 rounded transition-colors"
                  title="Delete task"
                >
                  ✕
                </button>
              </div>
            </div>
          ))}
        </div>
        <footer className="text-center text-sm text-zinc-500 dark:text-zinc-400">
          Made by <a href="https://kalenwallin.com" target="_blank" rel="noopener noreferrer" className="hover:text-zinc-700 dark:hover:text-zinc-200 underline">Kalen Wallin</a>
          Test message to see if auto refresh works.
        </footer>
      </main>
      <UpdateBanner show={newVersionAvailable} />
    </div>
  );
}
