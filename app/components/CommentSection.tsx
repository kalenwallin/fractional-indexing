"use client";

import { useState } from "react";
import { generateKeyBetween } from "fractional-indexing";
import { useLiveQuery } from "dexie-react-hooks";
import { db, type Comment } from "../db";
import { supabase } from "@/lib/supabase";

interface CommentSectionProps {
    itemId: string;
    username: string;
}

export function CommentSection({ itemId, username }: CommentSectionProps) {
    const comments = useLiveQuery(
        () => db.comments.where("itemId").equals(itemId).toArray(),
        [itemId]
    ) ?? [];

    const [draggedComment, setDraggedComment] = useState<Comment | null>(null);
    const [editingId, setEditingId] = useState<string | null>(null);
    const [editText, setEditText] = useState("");
    const [newCommentText, setNewCommentText] = useState("");
    const [isAddingComment, setIsAddingComment] = useState(false);

    const sortedComments = [...comments].sort((a, b) =>
        a.order < b.order ? -1 : a.order > b.order ? 1 : 0
    );

    const handleDragStart = (comment: Comment) => {
        setDraggedComment(comment);
    };

    const handleDragOver = (e: React.DragEvent<HTMLDivElement>) => {
        e.preventDefault();
    };

    const handleDrop = async (targetComment: Comment) => {
        if (!draggedComment || draggedComment.id === targetComment.id) return;

        const draggedIndex = sortedComments.findIndex((c) => c.id === draggedComment.id);
        const targetIndex = sortedComments.findIndex((c) => c.id === targetComment.id);

        let newOrder: string;

        if (draggedIndex < targetIndex) {
            // Moving down
            const nextComment = sortedComments[targetIndex + 1];
            newOrder = generateKeyBetween(targetComment.order, nextComment?.order || null);
        } else {
            // Moving up
            const prevComment = sortedComments[targetIndex - 1];
            newOrder = generateKeyBetween(prevComment?.order || null, targetComment.order);
        }

        // Update in IndexedDB
        await db.comments.update(draggedComment.id, { order: newOrder, updatedby: username });

        // Sync to Supabase
        await supabase
            .from("comments")
            .update({ order: newOrder, updatedby: username })
            .eq("id", draggedComment.id);

        setDraggedComment(null);
    };

    const handleAddComment = async () => {
        if (!newCommentText.trim()) return;

        const lastOrder = sortedComments[sortedComments.length - 1]?.order || null;
        const newOrder = generateKeyBetween(lastOrder, null);

        const newComment = {
            id: Date.now().toString(),
            item_id: itemId,
            text: newCommentText.trim(),
            order: newOrder,
            author: username || "Anonymous",
            created_at: new Date().toISOString(),
        };

        // Add to IndexedDB (with itemId property for local storage)
        await db.comments.add({
            id: newComment.id,
            itemId: newComment.item_id,
            text: newComment.text,
            order: newComment.order,
            author: newComment.author,
            createdAt: newComment.created_at,
        });

        // Sync to Supabase (with item_id property for database)
        await supabase.from("comments").insert([newComment]);

        // Reset state
        setNewCommentText("");
        setIsAddingComment(false);
    };

    const handleEditStart = (comment: Comment) => {
        setEditingId(comment.id);
        setEditText(comment.text);
    };

    const handleEditSave = async (commentId: string) => {
        if (editText.trim()) {
            // Update in IndexedDB
            await db.comments.update(commentId, { text: editText.trim(), updatedby: username });

            // Sync to Supabase
            await supabase
                .from("comments")
                .update({ text: editText.trim(), updatedby: username })
                .eq("id", commentId);
        }
        setEditingId(null);
        setEditText("");
    };

    const handleEditCancel = () => {
        setEditingId(null);
        setEditText("");
    };

    const handleKeyDown = (e: React.KeyboardEvent<HTMLInputElement>, commentId: string) => {
        if (e.key === "Enter") {
            handleEditSave(commentId);
        } else if (e.key === "Escape") {
            handleEditCancel();
        }
    };

    const handleDelete = async (commentId: string, e: React.MouseEvent) => {
        e.stopPropagation();

        // Delete from IndexedDB
        await db.comments.delete(commentId);

        // Sync to Supabase
        await supabase.from("comments").delete().eq("id", commentId);
    };

    const handleNewCommentKeyDown = (e: React.KeyboardEvent<HTMLInputElement>) => {
        if (e.key === "Enter") {
            handleAddComment();
        } else if (e.key === "Escape") {
            setIsAddingComment(false);
            setNewCommentText("");
        }
    };

    return (
        <div className="mt-4 px-4 space-y-2">
            <div className="flex items-center justify-between mb-2">
                <h3 className="text-sm font-semibold text-zinc-700 dark:text-zinc-300">
                    Comments ({sortedComments.length})
                </h3>
                {!isAddingComment && (
                    <button
                        onClick={() => setIsAddingComment(true)}
                        className="text-xs px-2 py-1 bg-blue-100 dark:bg-blue-900/30 text-blue-700 dark:text-blue-300 rounded hover:bg-blue-200 dark:hover:bg-blue-900/50 transition-colors cursor-pointer"
                    >
                        + Add Comment
                    </button>
                )}
            </div>

            {isAddingComment && (
                <div className="p-3 bg-blue-50 dark:bg-blue-900/20 border border-blue-200 dark:border-blue-800 rounded-lg space-y-2">
                    <input
                        type="text"
                        value={newCommentText}
                        onChange={(e) => setNewCommentText(e.target.value)}
                        onBlur={(e) => setNewCommentText(e.target.value.slice(0, 1000))}
                        onKeyDown={handleNewCommentKeyDown}
                        placeholder="Write a comment..."
                        autoFocus
                        className="w-full px-3 py-2 bg-white dark:bg-zinc-800 text-zinc-900 dark:text-zinc-50 border border-zinc-300 dark:border-zinc-700 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500 text-sm"
                    />
                    <div className="flex gap-2">
                        <button
                            onClick={handleAddComment}
                            disabled={!newCommentText.trim()}
                            className="flex-1 px-3 py-1.5 bg-blue-600 text-white text-sm rounded-lg hover:bg-blue-700 transition-colors disabled:bg-zinc-400 disabled:cursor-not-allowed"
                        >
                            Add
                        </button>
                        <button
                            onClick={() => {
                                setIsAddingComment(false);
                                setNewCommentText("");
                            }}
                            className="flex-1 px-3 py-1.5 bg-zinc-200 dark:bg-zinc-700 text-zinc-900 dark:text-zinc-50 text-sm rounded-lg hover:bg-zinc-300 dark:hover:bg-zinc-600 transition-colors"
                        >
                            Cancel
                        </button>
                    </div>
                </div>
            )}

            <div className="space-y-2">
                {sortedComments.map((comment) => (
                    <div
                        key={comment.id}
                        draggable={editingId !== comment.id}
                        onDragStart={() => handleDragStart(comment)}
                        onDragOver={handleDragOver}
                        onDrop={() => handleDrop(comment)}
                        className="p-3 bg-zinc-50 dark:bg-zinc-800/50 rounded-lg cursor-move hover:bg-zinc-100 dark:hover:bg-zinc-800 transition-colors border border-zinc-200 dark:border-zinc-700"
                    >
                        <div className="flex items-start justify-between gap-3">
                            <div className="flex-1 min-w-0">
                                {editingId === comment.id ? (
                                    <input
                                        type="text"
                                        value={editText}
                                        onChange={(e) => setEditText(e.target.value)}
                                        onBlur={(e) => { setEditText(e.target.value.slice(0, 1000)); handleEditSave(comment.id); }}
                                        onKeyDown={(e) => handleKeyDown(e, comment.id)}
                                        autoFocus
                                        className="w-full bg-white dark:bg-zinc-700 text-zinc-900 dark:text-zinc-50 px-2 py-1 rounded border-2 border-blue-500 focus:outline-none text-sm"
                                    />
                                ) : (
                                    <div className="space-y-1">
                                        <p
                                            className="text-sm text-zinc-900 dark:text-zinc-50 cursor-pointer hover:text-blue-600 dark:hover:text-blue-400"
                                            onClick={() => handleEditStart(comment)}
                                        >
                                            {comment.text}
                                        </p>
                                        <div className="flex items-center gap-2 text-xs text-zinc-500 dark:text-zinc-400">
                                            <span>{comment.author}</span>
                                            {comment.updatedby !== undefined && (
                                                <>
                                                    <span>•</span>
                                                    <span>Updated by {comment.updatedby || "Anonymous"}</span>
                                                </>
                                            )}
                                            <span>•</span>
                                            <span className="font-mono">{comment.order}</span>
                                        </div>
                                    </div>
                                )}
                            </div>
                            <button
                                onClick={(e) => handleDelete(comment.id, e)}
                                className="px-1.5 py-0.5 text-red-600 hover:text-red-700 dark:text-red-400 dark:hover:text-red-300 hover:bg-red-50 dark:hover:bg-red-900/20 rounded transition-colors text-sm cursor-pointer"
                                title="Delete comment"
                            >
                                ✕
                            </button>
                        </div>
                    </div>
                ))}
            </div>

            {sortedComments.length === 0 && !isAddingComment && (
                <p className="text-sm text-zinc-500 dark:text-zinc-400 italic py-2">
                    No comments yet. Click &ldquo;Add Comment&rdquo; to start a discussion.
                </p>
            )}
        </div>
    );
}
