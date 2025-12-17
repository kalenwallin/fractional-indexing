"use client";

import { useState, useEffect } from "react";
import { generateKeyBetween } from "fractional-indexing";
import { useLiveQuery } from "dexie-react-hooks";
import { db, type Item } from "./db";
import { supabase } from "@/lib/supabase";
import { useAutoRefresh } from "./hooks/useAutoRefresh";
import { UpdateBanner } from "./components/UpdateBanner";
import { CommentSection } from "./components/CommentSection";

export default function Home() {
  // Check for new version
  const newVersionAvailable = useAutoRefresh(60000); // Check every 60 seconds

  // Use useLiveQuery for realtime data fetching
  const items = useLiveQuery(() => db.items.toArray()) ?? [];
  const allComments = useLiveQuery(() => db.comments.toArray()) ?? [];
  const lists = useLiveQuery(() => db.lists.toArray()) ?? [];
  const [selectedListId, setSelectedListId] = useState<string | null>(null);
  const [creatingList, setCreatingList] = useState(false);
  const [newListName, setNewListName] = useState("");
  const [newListDescription, setNewListDescription] = useState("");
  const [draggedItem, setDraggedItem] = useState<Item | null>(null);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [editText, setEditText] = useState("");
  const [username, setUsername] = useState("");
  const [showSuccess, setShowSuccess] = useState(false);
  const [newItemText, setNewItemText] = useState("");
  const [addingPosition, setAddingPosition] = useState<'top' | 'bottom' | null>(null);
  const [expandedItemId, setExpandedItemId] = useState<string | null>(null);
  const [movingItemId, setMovingItemId] = useState<string | null>(null);
  const [moveTargetListId, setMoveTargetListId] = useState<string | null>(null);
  const [movePosition, setMovePosition] = useState<'top' | 'bottom'>('bottom');

  // Initialize with default items if database is empty, and sync from Supabase
  useEffect(() => {
    const initializeItems = async () => {
      // Fetch lists from Supabase
      const { data: supabaseLists, error: listsError } = await supabase
        .from("lists")
        .select("*")
        .order("created_at", { ascending: true });

      if (listsError) {
        console.error("Error fetching lists from Supabase:", listsError);
      } else if (supabaseLists && supabaseLists.length > 0) {
        await db.lists.clear();
        await db.lists.bulkAdd(supabaseLists.map(list => ({
          id: list.id,
          name: list.name,
          description: list.description,
          author: list.author,
          createdAt: list.created_at,
          updatedAt: list.updated_at
        })));
      }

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
          author: item.author,
          updatedby: item.updatedby,
          completed: item.completed || false,
          listId: item.list_id || null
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

      // Fetch comments from Supabase
      const { data: supabaseComments, error: commentsError } = await supabase
        .from("comments")
        .select("*")
        .order("order", { ascending: true });

      if (commentsError) {
        console.error("Error fetching comments from Supabase:", commentsError);
      } else if (supabaseComments && supabaseComments.length > 0) {
        // Sync Supabase comments to IndexedDB
        await db.comments.clear();
        await db.comments.bulkAdd(supabaseComments.map(comment => ({
          id: comment.id,
          itemId: comment.item_id,
          text: comment.text,
          order: comment.order,
          author: comment.author,
          createdAt: comment.created_at
        })));
      }
    };

    initializeItems();

    // Setup realtime subscription for items
    const itemsChannel = supabase
      .channel("items-changes")
      .on(
        "postgres_changes",
        { event: "*", schema: "public", table: "items" },
        async (payload) => {
          console.log("Items change received!", payload);

          if (payload.eventType === "INSERT") {
            const newItem = payload.new as { id: string; text: string; order: string; author?: string; updatedby?: string; completed?: boolean; list_id?: string | null };
            await db.items.put({ id: newItem.id, text: newItem.text, order: newItem.order, author: newItem.author, updatedby: newItem.updatedby, completed: newItem.completed || false, listId: newItem.list_id || null });
          } else if (payload.eventType === "UPDATE") {
            const updatedItem = payload.new as { id: string; text: string; order: string; author?: string; updatedby?: string; completed?: boolean; list_id?: string | null };
            await db.items.update(updatedItem.id, { text: updatedItem.text, order: updatedItem.order, author: updatedItem.author, updatedby: updatedItem.updatedby, completed: updatedItem.completed, listId: updatedItem.list_id });
          } else if (payload.eventType === "DELETE") {
            const oldItem = payload.old as { id: string };
            await db.items.delete(oldItem.id);
          }
        }
      )
      .subscribe();

    // Setup realtime subscription for comments
    const commentsChannel = supabase
      .channel("comments-changes")
      .on(
        "postgres_changes",
        { event: "*", schema: "public", table: "comments" },
        async (payload) => {
          console.log("Comments change received!", payload);

          if (payload.eventType === "INSERT") {
            const newComment = payload.new as { id: string; item_id: string; text: string; order: string; author?: string; created_at: string };
            await db.comments.put({
              id: newComment.id,
              itemId: newComment.item_id,
              text: newComment.text,
              order: newComment.order,
              author: newComment.author,
              createdAt: newComment.created_at
            });
          } else if (payload.eventType === "UPDATE") {
            const updatedComment = payload.new as { id: string; item_id: string; text: string; order: string; author?: string; created_at: string };
            await db.comments.update(updatedComment.id, {
              itemId: updatedComment.item_id,
              text: updatedComment.text,
              order: updatedComment.order,
              author: updatedComment.author,
              createdAt: updatedComment.created_at
            });
          } else if (payload.eventType === "DELETE") {
            const oldComment = payload.old as { id: string };
            await db.comments.delete(oldComment.id);
          }
        }
      )
      .subscribe();

    // Setup realtime subscription for lists
    const listsChannel = supabase
      .channel("lists-changes")
      .on(
        "postgres_changes",
        { event: "*", schema: "public", table: "lists" },
        async (payload) => {
          console.log("Lists change received!", payload);

          if (payload.eventType === "INSERT") {
            const newList = payload.new as { id: string; name: string; description?: string; author?: string; created_at?: string; updated_at?: string };
            await db.lists.put({
              id: newList.id,
              name: newList.name,
              description: newList.description,
              author: newList.author,
              createdAt: newList.created_at,
              updatedAt: newList.updated_at
            });
          } else if (payload.eventType === "UPDATE") {
            const updatedList = payload.new as { id: string; name: string; description?: string; author?: string; created_at?: string; updated_at?: string };
            await db.lists.update(updatedList.id, {
              name: updatedList.name,
              description: updatedList.description,
              author: updatedList.author,
              createdAt: updatedList.created_at,
              updatedAt: updatedList.updated_at
            });
          } else if (payload.eventType === "DELETE") {
            const oldList = payload.old as { id: string };
            await db.lists.delete(oldList.id);
          }
        }
      )
      .subscribe();

    return () => {
      supabase.removeChannel(itemsChannel);
      supabase.removeChannel(commentsChannel);
      supabase.removeChannel(listsChannel);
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

    // Filter items to only include those in the current list context
    const listItems = items.filter(item => {
      if (selectedListId === null) {
        return !item.listId;
      }
      return item.listId === selectedListId;
    });

    const sortedItems = [...listItems].sort((a, b) =>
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

  const handleCreateList = async () => {
    if (!newListName.trim()) return;

    const timestamp = new Date().toISOString();
    const newList = {
      id: Date.now().toString(),
      name: newListName.trim(),
      description: newListDescription.trim() || null,
      author: username || "Anonymous",
      createdAt: timestamp,
      updatedAt: timestamp,
    };

    // Add to IndexedDB first (for immediate local update)
    await db.lists.add(newList);

    // Sync to Supabase (with snake_case field names)
    const { error } = await supabase.from("lists").insert([{
      id: newList.id,
      name: newList.name,
      description: newList.description,
      author: newList.author,
      created_at: newList.createdAt,
      updated_at: newList.updatedAt,
    }]);

    if (error) {
      console.error("Error creating list:", error);
    }

    // Reset state
    setCreatingList(false);
    setNewListName("");
    setNewListDescription("");
    setSelectedListId(newList.id);

    // Show success indicator
    setShowSuccess(true);
    setTimeout(() => setShowSuccess(false), 2000);
  };

  const cancelCreateList = () => {
    setCreatingList(false);
    setNewListName("");
    setNewListDescription("");
  };

  const confirmAddItem = async () => {
    if (!newItemText.trim() || !addingPosition) return;

    const filteredItems = items.filter(item => item.listId === selectedListId);
    const sortedItems = [...filteredItems].sort((a, b) =>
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
      author: username || "Anonymous",
      updatedby: username || "Anonymous",
      completed: false,
      listId: selectedListId,
    };

    // Add to IndexedDB
    await db.items.add(newItem);

    // Sync to Supabase (convert to snake_case field names)
    const { error } = await supabase.from("items").insert([{
      id: newItem.id,
      text: newItem.text,
      order: newItem.order,
      author: newItem.author,
      updatedby: newItem.updatedby,
      completed: newItem.completed,
      list_id: newItem.listId,
    }]);

    if (error) {
      console.error("Error inserting item to Supabase:", error);
    }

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

  const startMoveItem = (itemId: string) => {
    setMovingItemId(itemId);
    setMoveTargetListId(null);
    setMovePosition('bottom');
  };

  const cancelMoveItem = () => {
    setMovingItemId(null);
    setMoveTargetListId(null);
    setMovePosition('bottom');
  };

  const confirmMoveItem = async () => {
    if (!movingItemId) return;

    // Get items in the target list
    const targetItems = items.filter(item => item.listId === moveTargetListId);
    const sortedTargetItems = [...targetItems].sort((a, b) =>
      a.order < b.order ? -1 : a.order > b.order ? 1 : 0
    );

    let newOrder: string;
    if (movePosition === 'top') {
      const firstOrder = sortedTargetItems[0]?.order || null;
      newOrder = generateKeyBetween(null, firstOrder);
    } else {
      const lastOrder = sortedTargetItems[sortedTargetItems.length - 1]?.order || null;
      newOrder = generateKeyBetween(lastOrder, null);
    }

    // Update in IndexedDB
    await db.items.update(movingItemId, {
      listId: moveTargetListId,
      order: newOrder,
      updatedby: username || "Anonymous"
    });

    // Sync to Supabase
    await supabase
      .from("items")
      .update({
        list_id: moveTargetListId,
        order: newOrder,
        updatedby: username || "Anonymous"
      })
      .eq("id", movingItemId);

    // Reset state
    cancelMoveItem();

    // Show success indicator
    setShowSuccess(true);
    setTimeout(() => setShowSuccess(false), 2000);
  };

  const filteredItems = items.filter(item => {
    if (selectedListId === null) {
      // Show items with no list (null, undefined, or empty string)
      return !item.listId;
    }
    // Show items matching the selected list
    return item.listId === selectedListId;
  });
  const sortedItems = [...filteredItems].sort((a, b) =>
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
              onBlur={(e) => setUsername(e.target.value.slice(0, 255))}
              placeholder="Enter your name..."
              className="px-3 py-2 bg-white dark:bg-zinc-800 text-zinc-900 dark:text-zinc-50 border border-zinc-300 dark:border-zinc-700 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500"
            />
          </div>

          {/* List Selection and Creation */}
          <div className="flex flex-col gap-2">
            <label htmlFor="listSelector" className="text-sm font-medium text-zinc-700 dark:text-zinc-300">
              Select List
            </label>
            {creatingList ? (
              <div className="flex flex-col gap-2 p-4 bg-purple-50 dark:bg-purple-900/20 border-2 border-purple-300 dark:border-purple-700 rounded-lg">
                <input
                  type="text"
                  value={newListName}
                  onChange={(e) => setNewListName(e.target.value)}
                  onBlur={(e) => setNewListName(e.target.value.slice(0, 255))}
                  placeholder="List name..."
                  autoFocus
                  className="px-3 py-2 bg-white dark:bg-zinc-800 text-zinc-900 dark:text-zinc-50 border border-zinc-300 dark:border-zinc-700 rounded-lg focus:outline-none focus:ring-2 focus:ring-purple-500"
                />
                <div className="flex gap-2">
                  <button
                    onClick={handleCreateList}
                    disabled={!newListName.trim()}
                    className="flex-1 px-4 py-2 bg-purple-600 text-white rounded-lg hover:bg-purple-700 transition-colors disabled:bg-zinc-400 disabled:cursor-not-allowed"
                  >
                    Create List
                  </button>
                  <button
                    onClick={cancelCreateList}
                    className="flex-1 px-4 py-2 bg-zinc-200 dark:bg-zinc-700 text-zinc-900 dark:text-zinc-50 rounded-lg hover:bg-zinc-300 dark:hover:bg-zinc-600 transition-colors"
                  >
                    Cancel
                  </button>
                </div>
              </div>
            ) : (
              <div className="flex gap-2">
                <select
                  id="listSelector"
                  value={selectedListId || ""}
                  onChange={(e) => setSelectedListId(e.target.value || null)}
                  className="flex-1 px-3 py-2 bg-white dark:bg-zinc-800 text-zinc-900 dark:text-zinc-50 border border-zinc-300 dark:border-zinc-700 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500"
                >
                  <option value="">All Items (No List)</option>
                  {lists.map(list => (
                    <option key={list.id} value={list.id}>
                      {list.name}
                    </option>
                  ))}
                </select>
                <button
                  onClick={() => setCreatingList(true)}
                  className="px-4 py-2 bg-purple-600 text-white rounded-lg hover:bg-purple-700 transition-colors whitespace-nowrap"
                >
                  + New List
                </button>
              </div>
            )}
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
                onBlur={(e) => setNewItemText(e.target.value.slice(0, 255))}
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
                  className="flex-1 sm:flex-none px-4 py-2 bg-blue-600 text-white rounded-lg hover:bg-blue-700 transition-colors cursor-pointer"
                >
                  Add to Top
                </button>
                <button
                  onClick={() => startAddItem('bottom')}
                  className="flex-1 sm:flex-none px-4 py-2 bg-blue-600 text-white rounded-lg hover:bg-blue-700 transition-colors cursor-pointer"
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
          {sortedItems.map((item, index) => (
            <div key={item.id} className="flex flex-col">
              <div
                draggable={editingId !== item.id}
                onDragStart={() => handleDragStart(item)}
                onDragOver={handleDragOver}
                onDrop={() => handleDrop(item)}
                className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-1 sm:gap-4 p-4 bg-zinc-100 dark:bg-zinc-800 rounded-lg cursor-move hover:bg-zinc-200 dark:hover:bg-zinc-700 transition-colors"
              >
                {/* Mobile: Row 1 - Checkbox, Order & Actions */}
                <div className="flex sm:hidden items-center justify-between">
                  <input
                    type="checkbox"
                    checked={item.completed || false}
                    onChange={() => handleToggleComplete(item.id, item.completed || false)}
                    className="w-5 h-5 cursor-pointer rounded border-2 border-zinc-300 dark:border-zinc-600 bg-white dark:bg-zinc-700 appearance-none checked:bg-blue-600 checked:border-blue-600 checked:dark:bg-blue-600 checked:dark:border-blue-600 focus:ring-2 focus:ring-blue-500 relative checked:after:content-['✓'] checked:after:absolute checked:after:left-1/2 checked:after:top-1/2 checked:after:-translate-x-1/2 checked:after:-translate-y-1/2 checked:after:text-white checked:after:text-sm checked:after:font-bold"
                    title={item.completed ? "Mark as incomplete" : "Mark as complete"}
                  />
                  <div className="flex items-center gap-2">
                    <span className="text-xs text-zinc-500 dark:text-zinc-400 font-mono">
                      {item.order}
                    </span>
                    <button
                      onClick={() => startMoveItem(item.id)}
                      className="pl-2 pr-1 py-1 text-zinc-600 hover:text-zinc-700 dark:text-zinc-400 dark:hover:text-zinc-300 hover:bg-zinc-200 dark:hover:bg-zinc-700 rounded transition-colors cursor-pointer"
                      title="Move to list"
                    >
                      <svg
                        xmlns="http://www.w3.org/2000/svg"
                        width="18"
                        height="18"
                        viewBox="0 0 24 24"
                        fill="none"
                        stroke="currentColor"
                        strokeWidth="2"
                        strokeLinecap="round"
                        strokeLinejoin="round"
                      >
                        <polyline points="5 9 2 12 5 15" />
                        <polyline points="9 5 12 2 15 5" />
                        <polyline points="15 19 12 22 9 19" />
                        <polyline points="19 9 22 12 19 15" />
                        <line x1="2" y1="12" x2="22" y2="12" />
                        <line x1="12" y1="2" x2="12" y2="22" />
                      </svg>
                    </button>
                    <button
                      onClick={() => setExpandedItemId(expandedItemId === item.id ? null : item.id)}
                      className="pl-1 pr-2 py-1 text-zinc-600 hover:text-zinc-700 dark:text-zinc-400 dark:hover:text-zinc-300 hover:bg-zinc-200 dark:hover:bg-zinc-700 rounded transition-colors cursor-pointer relative"
                      title="Toggle comments"
                    >
                      <svg
                        xmlns="http://www.w3.org/2000/svg"
                        width="18"
                        height="18"
                        viewBox="0 0 24 24"
                        fill="none"
                        stroke="currentColor"
                        strokeWidth="2"
                        strokeLinecap="round"
                        strokeLinejoin="round"
                      >
                        <path d="M7.9 20A9 9 0 1 0 4 16.1L2 22Z" />
                      </svg>
                      {allComments.filter(c => c.itemId === item.id).length > 0 && (
                        <span className="absolute -top-1 -right-1 bg-blue-600 text-white text-[10px] font-semibold rounded-full min-w-4 h-4 flex items-center justify-center px-1">
                          {allComments.filter(c => c.itemId === item.id).length}
                        </span>
                      )}
                    </button>
                    <button
                      onClick={(e) => handleDelete(item.id, e)}
                      className="pr-2 py-1 text-red-600 hover:text-red-700 dark:text-red-400 dark:hover:text-red-300 hover:bg-red-50 dark:hover:bg-red-900/20 rounded transition-colors cursor-pointer"
                      title="Delete task"
                    >
                      ✕
                    </button>
                  </div>
                </div>

                {/* Mobile: Row 2 - Index & Name / Desktop: All content in one row */}
                <div className="flex-1 flex items-center gap-4 min-w-0">
                  <span className="text-zinc-500 dark:text-zinc-400 font-semibold text-sm min-w-[1rem] text-center">
                    {index + 1}.
                  </span>
                  <input
                    type="checkbox"
                    checked={item.completed || false}
                    onChange={() => handleToggleComplete(item.id, item.completed || false)}
                    className="hidden sm:block w-5 h-5 cursor-pointer rounded border-2 border-zinc-300 dark:border-zinc-600 bg-white dark:bg-zinc-700 appearance-none checked:bg-blue-600 checked:border-blue-600 checked:dark:bg-blue-600 checked:dark:border-blue-600 focus:ring-2 focus:ring-blue-500 relative checked:after:content-['✓'] checked:after:absolute checked:after:left-1/2 checked:after:top-1/2 checked:after:-translate-x-1/2 checked:after:-translate-y-1/2 checked:after:text-white checked:after:text-sm checked:after:font-bold"
                    title={item.completed ? "Mark as incomplete" : "Mark as complete"}
                  />
                  {editingId === item.id ? (
                    <input
                      type="text"
                      value={editText}
                      onChange={(e) => setEditText(e.target.value)}
                      onBlur={(e) => { setEditText(e.target.value.slice(0, 255)); handleEditSave(item.id); }}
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
                      {/* Mobile: Row 3 - Author & Updated By / Desktop: Show inline */}
                      <div className="flex gap-2 text-xs text-zinc-500 dark:text-zinc-400">
                        {item.author && (
                          <span className="truncate" title={`${item.author}`}>
                            {item.author}
                          </span>
                        )}
                        {(item.author && item.updatedby) && (
                          <span>•</span>
                        )}
                        {item.updatedby && (
                          <span className="truncate" title={`Updated by ${item.updatedby}`}>
                            Updated by {item.updatedby}
                          </span>
                        )}
                      </div>
                    </div>
                  )}
                </div>

                {/* Desktop: Order & Actions */}
                <div className="hidden sm:flex items-center gap-3">
                  <span className="text-xs text-zinc-500 dark:text-zinc-400 font-mono">
                    {item.order}
                  </span>
                  <button
                    onClick={() => startMoveItem(item.id)}
                    className="pl-2 pr-1 py-1 text-zinc-600 hover:text-zinc-700 dark:text-zinc-400 dark:hover:text-zinc-300 hover:bg-zinc-200 dark:hover:bg-zinc-700 rounded transition-colors cursor-pointer"
                    title="Move to list"
                  >
                    <svg
                      xmlns="http://www.w3.org/2000/svg"
                      width="18"
                      height="18"
                      viewBox="0 0 24 24"
                      fill="none"
                      stroke="currentColor"
                      strokeWidth="2"
                      strokeLinecap="round"
                      strokeLinejoin="round"
                    >
                      <polyline points="5 9 2 12 5 15" />
                      <polyline points="9 5 12 2 15 5" />
                      <polyline points="15 19 12 22 9 19" />
                      <polyline points="19 9 22 12 19 15" />
                      <line x1="2" y1="12" x2="22" y2="12" />
                      <line x1="12" y1="2" x2="12" y2="22" />
                    </svg>
                  </button>
                  <button
                    onClick={() => setExpandedItemId(expandedItemId === item.id ? null : item.id)}
                    className="pl-1 pr-2 py-1 text-zinc-600 hover:text-zinc-700 dark:text-zinc-400 dark:hover:text-zinc-300 hover:bg-zinc-200 dark:hover:bg-zinc-700 rounded transition-colors cursor-pointer relative"
                    title="Toggle comments"
                  >
                    <svg
                      xmlns="http://www.w3.org/2000/svg"
                      width="18"
                      height="18"
                      viewBox="0 0 24 24"
                      fill="none"
                      stroke="currentColor"
                      strokeWidth="2"
                      strokeLinecap="round"
                      strokeLinejoin="round"
                    >
                      <path d="M7.9 20A9 9 0 1 0 4 16.1L2 22Z" />
                    </svg>
                    {allComments.filter(c => c.itemId === item.id).length > 0 && (
                      <span className="absolute -top-1 -right-1 bg-blue-600 text-white text-[10px] font-semibold rounded-full min-w-4 h-4 flex items-center justify-center px-1">
                        {allComments.filter(c => c.itemId === item.id).length}
                      </span>
                    )}
                  </button>

                  <button
                    onClick={(e) => handleDelete(item.id, e)}
                    className="pr-2 py-1 text-red-600 hover:text-red-700 dark:text-red-400 dark:hover:text-red-300 hover:bg-red-50 dark:hover:bg-red-900/20 rounded transition-colors cursor-pointer"
                    title="Delete task"
                  >
                    ✕
                  </button>
                </div>
              </div>
              {expandedItemId === item.id && (
                <div className="bg-zinc-50 dark:bg-zinc-800/50 rounded-b-lg border-t border-zinc-200 dark:border-zinc-700 pb-4">
                  <CommentSection itemId={item.id} username={username} />
                </div>
              )}
            </div>
          ))}
        </div>
        <footer className="text-center text-sm text-zinc-500 dark:text-zinc-400">
          Made by <a href="https://kalenwallin.com" target="_blank" rel="noopener noreferrer" className="hover:text-zinc-700 dark:hover:text-zinc-200 underline">Kalen Wallin</a>
        </footer>
      </main>
      <UpdateBanner show={newVersionAvailable} />

      {/* Move Item Modal */}
      {movingItemId && (
        <div className="fixed inset-0 bg-black/50 flex items-center justify-center z-50" onClick={cancelMoveItem}>
          <div className="bg-white dark:bg-zinc-800 rounded-lg shadow-xl p-6 w-full max-w-md" onClick={(e) => e.stopPropagation()}>
            <h2 className="text-xl font-bold text-zinc-900 dark:text-zinc-50 mb-4">Move Item to List</h2>
            <div className="flex flex-col gap-4">
              <div>
                <label className="block text-sm font-medium text-zinc-700 dark:text-zinc-300 mb-2">
                  Select Target List
                </label>
                <select
                  value={moveTargetListId || ""}
                  onChange={(e) => setMoveTargetListId(e.target.value || null)}
                  className="w-full px-3 py-2 bg-white dark:bg-zinc-900 text-zinc-900 dark:text-zinc-50 border border-zinc-300 dark:border-zinc-700 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500"
                >
                  <option value="">No List</option>
                  {lists.map(list => (
                    <option key={list.id} value={list.id}>
                      {list.name}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="block text-sm font-medium text-zinc-700 dark:text-zinc-300 mb-2">
                  Position
                </label>
                <div className="flex gap-2">
                  <button
                    onClick={() => setMovePosition('top')}
                    className={`flex-1 px-4 py-2 rounded-lg transition-colors cursor-pointer ${movePosition === 'top'
                      ? 'bg-blue-600 text-white'
                      : 'bg-zinc-200 dark:bg-zinc-700 text-zinc-900 dark:text-zinc-50 hover:bg-zinc-300 dark:hover:bg-zinc-600'
                      }`}
                  >
                    Top
                  </button>
                  <button
                    onClick={() => setMovePosition('bottom')}
                    className={`flex-1 px-4 py-2 rounded-lg transition-colors cursor-pointer ${movePosition === 'bottom'
                      ? 'bg-blue-600 text-white'
                      : 'bg-zinc-200 dark:bg-zinc-700 text-zinc-900 dark:text-zinc-50 hover:bg-zinc-300 dark:hover:bg-zinc-600'
                      }`}
                  >
                    Bottom
                  </button>
                </div>
              </div>
              <div className="flex gap-2 mt-2">
                <button
                  onClick={confirmMoveItem}
                  className="flex-1 px-4 py-2 bg-blue-600 text-white rounded-lg hover:bg-blue-700 transition-colors cursor-pointer"
                >
                  Move Item
                </button>
                <button
                  onClick={cancelMoveItem}
                  className="flex-1 px-4 py-2 bg-zinc-200 dark:bg-zinc-700 text-zinc-900 dark:text-zinc-50 rounded-lg hover:bg-zinc-300 dark:hover:bg-zinc-600 transition-colors cursor-pointer"
                >
                  Cancel
                </button>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
