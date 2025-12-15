import Dexie, { type EntityTable } from "dexie";

export interface Item {
  id: string;
  text: string;
  order: string;
  author?: string | null;
  updatedby?: string | null;
  completed?: boolean;
  listId?: string | null;
}

export interface Comment {
  id: string;
  itemId: string;
  text: string;
  order: string;
  author?: string | null;
  updatedby?: string | null;
  createdAt: string;
}

export interface List {
  id: string;
  name: string;
  description?: string | null;
  author?: string | null;
  createdAt?: string | null;
  updatedAt?: string | null;
}

const db = new Dexie("FractionalIndexingDB") as Dexie & {
  items: EntityTable<Item, "id">;
  comments: EntityTable<Comment, "id">;
  lists: EntityTable<List, "id">;
};

// Schema declaration
db.version(1).stores({
  items: "id, order", // Primary key and indexed props
});

// Add new version for comments table
db.version(2).stores({
  items: "id, order",
  comments: "id, itemId, order", // Primary key and indexed props
});

// Add new version for lists table
db.version(3).stores({
  items: "id, order, listId",
  comments: "id, itemId, order",
  lists: "id", // Primary key
}).upgrade(tx => {
  // Migration for existing items - ensure listId field exists
  return tx.table("items").toCollection().modify(item => {
    if (item.listId === undefined) {
      item.listId = null;
    }
  });
});

export { db };
